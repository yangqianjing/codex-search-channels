import { pathToFileURL } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { DEFAULT_CHANNELS } from "./types.js";
import { PLUGIN_VERSION } from "./version.js";
import { createSearchProviders, searchAcrossChannels } from "./search.js";
import {
  listChannelsOutputShape,
  searchInputShape,
  searchOutputShape,
} from "./schemas.js";
import type { SearchResponse } from "./types.js";

const SERVER_NAME = "search-channels";

const INSTRUCTIONS = [
  "Use search_web for current web information or when the user names Exa or Keenable.",
  "When the user specifies channels, pass those exact channel ids and channel_mode=strict.",
  "Use channel_mode=preferred only when the user explicitly allows fallback.",
  "Call list_search_channels when you need to check which providers are configured.",
  "Never ask the user to paste API keys into chat.",
].join(" ");

function formatSearchText(response: SearchResponse): string {
  const lines: string[] = [];
  lines.push(
    `Search completed via ${response.channels_used.length > 0 ? response.channels_used.join(", ") : "no channel"}.`
  );

  if (response.results.length > 0) {
    lines.push("");
    for (const result of response.results) {
      lines.push(`${result.rank}. ${result.title}`);
      lines.push(`   ${result.url}`);
      lines.push(`   Channels: ${result.channels.join(", ")}`);
      if (result.published_at) lines.push(`   Published: ${result.published_at}`);
      if (result.snippet) lines.push(`   ${result.snippet.replace(/\s+/g, " ").trim()}`);
      lines.push("");
    }
  } else {
    lines.push("No results were returned.");
  }

  if (response.errors.length > 0) {
    lines.push("Errors:");
    for (const error of response.errors) {
      lines.push(`- ${error.channel}: ${error.code} - ${error.message}`);
    }
  }

  if (response.warnings.length > 0) {
    lines.push("Warnings:");
    for (const warning of response.warnings) {
      lines.push(`- ${warning.channel ? `${warning.channel}: ` : ""}${warning.message}`);
    }
  }

  return lines.join("\n").trim();
}

export function createSearchServer(): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, version: PLUGIN_VERSION },
    { instructions: INSTRUCTIONS }
  );

  server.registerTool(
    "list_search_channels",
    {
      title: "List search channels",
      description:
        "List configured web search channels, their authentication state, provider-specific search modes, and limitations. Use before a strict search when availability is uncertain.",
      inputSchema: {},
      outputSchema: listChannelsOutputShape,
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
      },
    },
    async () => {
      const channels = createSearchProviders().map((provider) => provider.status());
      const payload = {
        default_channels: [...DEFAULT_CHANNELS],
        channels,
        strategies: {
          fast: "Latency-sensitive lookup, such as current facts or quick documentation checks.",
          balanced: "Default quality/latency tradeoff for normal web search.",
          deep: "Broader or more expensive research. Native depth varies by provider.",
        },
        guidance: [
          "Exa requires EXA_API_KEY. Keenable works without a key through its shared public endpoint.",
          "An explicit user channel choice must be passed to search_web with channel_mode=strict.",
          "Use channel_mode=preferred only when the user permits another channel as a fallback.",
          "API keys must be configured in the environment before Codex starts and must never be pasted into chat.",
        ],
      };

      return {
        structuredContent: payload as unknown as Record<string, unknown>,
        content: [
          {
            type: "text",
            text: channels
              .map((channel) => {
                const auth = channel.configured ? "API key configured" : channel.auth_mode;
                return `${channel.id}: ${channel.available ? "available" : "unavailable"} (${auth})`;
              })
              .join("\n"),
          },
        ],
      };
    }
  );

  server.registerTool(
    "search_web",
    {
      title: "Search the web across channels",
      description:
        "Search one or more configured web channels and return deduplicated results with provider provenance. If the user names Exa or Keenable, pass the exact channel ids and channel_mode=strict. Use channel_mode=preferred only when fallback is explicitly allowed.",
      inputSchema: searchInputShape,
      outputSchema: searchOutputShape,
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
    },
    async (input) => {
      const response = await searchAcrossChannels(input);
      const hasNoResults = response.results.length === 0;
      const shouldFail = hasNoResults && response.errors.length > 0;

      return {
        structuredContent: response as unknown as Record<string, unknown>,
        content: [{ type: "text", text: formatSearchText(response) }],
        ...(shouldFail ? { isError: true } : {}),
      };
    }
  );

  return server;
}

async function main(): Promise<void> {
  const server = createSearchServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

const entrypoint = process.argv[1] ? pathToFileURL(process.argv[1]).href : "";
if (import.meta.url === entrypoint) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.stack ?? error.message : String(error));
    process.exitCode = 1;
  });
}
