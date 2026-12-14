import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  SEARCH_CONSOLE_MIME_TYPE,
  SEARCH_CONSOLE_URI,
  SEARCH_GUIDANCE,
  STRATEGY_DESCRIPTIONS,
  createConsoleState,
} from "./console.js";
import { DEFAULT_CHANNELS } from "./types.js";
import { getSearchStrategyDocument } from "./strategy.js";
import { formatUsageText, getChannelUsage } from "./usage.js";
import { activity } from "./activity.js";
import { PLUGIN_VERSION } from "./version.js";
import { createSearchProviders, searchAcrossChannels } from "./search.js";
import {
  activityInputShape,
  activityOutputShape,
  consoleOutputShape,
  listChannelsOutputShape,
  searchInputShape,
  searchOutputShape,
  strategyOutputShape,
  usageOutputShape,
} from "./schemas.js";
import type { SearchResponse } from "./types.js";

const SERVER_NAME = "search-channels";
const CONSOLE_HTML_URL = new URL("../ui/search-console.html", import.meta.url);
const PLUGIN_ICON_URL = new URL("../assets/icon.svg", import.meta.url);
const PLUGIN_ICON_DATA_URI = `data:image/svg+xml;base64,${readFileSync(PLUGIN_ICON_URL).toString("base64")}`;

const CONSOLE_RESOURCE_META = {
  "openai/widgetDescription":
    "Search Channels management console for provider usage, balances, status and local call records.",
  "openai/widgetPrefersBorder": true,
  "openai/widgetCSP": {
    connect_domains: [],
    resource_domains: [],
    frame_domains: [],
  },
  ui: {
    prefersBorder: true,
    csp: {
      connectDomains: [],
      resourceDomains: [],
      frameDomains: [],
    },
  },
  "openai/ui": {
    preferredDisplayMode: "fullscreen",
    availableDisplayModes: ["fullscreen"],
  },
} as const;

const INSTRUCTIONS = [
  "Use search_web for current web information or when the user names Exa or Keenable.",
  "Use open_search_console when the user asks to open, manage, inspect, or view the Search Channels dashboard or console.",
  "When the user specifies channels, pass those exact channel ids and channel_mode=strict.",
  "Use channel_mode=preferred only when the user explicitly allows fallback.",
  "Call list_search_channels when you need to check which providers are configured.",
  "Use get_channel_usage when the user asks about provider balance, credits, or usage. Never expose API key values.",
  "Use get_search_activity for local call records, counts and failures. Local attempts differ from billed requests.",
  "Use get_search_strategy when the user asks to inspect the current search strategy or SKILL.md content.",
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

async function readConsoleHtml(): Promise<string> {
  return readFile(CONSOLE_HTML_URL, "utf8");
}

export function createSearchServer(): McpServer {
  const server = new McpServer(
    {
      name: SERVER_NAME,
      version: PLUGIN_VERSION,
      icons: [{ src: PLUGIN_ICON_DATA_URI, mimeType: "image/svg+xml", sizes: ["any"] }],
    },
    { instructions: INSTRUCTIONS }
  );

  server.registerResource(
    "search-console",
    SEARCH_CONSOLE_URI,
    {
      title: "Search Channels Console",
      description:
        "Interactive management console for Search Channels provider usage, balances, status and search activity.",
      mimeType: SEARCH_CONSOLE_MIME_TYPE,
      _meta: CONSOLE_RESOURCE_META,
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: SEARCH_CONSOLE_MIME_TYPE,
          text: await readConsoleHtml(),
          _meta: CONSOLE_RESOURCE_META,
        },
      ],
    })
  );

  server.registerTool(
    "open_search_console",
    {
      title: "Search Channels",
      description:
        "Open the full-screen Search Channels workspace. Use when the user asks to open, view, inspect, or manage the search dashboard, provider usage, balances, call history or search settings.",
      inputSchema: {},
      outputSchema: consoleOutputShape,
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
      },
      _meta: {
        ui: { resourceUri: SEARCH_CONSOLE_URI },
        "ui/resourceUri": SEARCH_CONSOLE_URI,
        "openai/ui": {
          entrypoints: [{ type: "global" }],
          preferredModelDisplayMode: "fullscreen",
        },
        "openai/outputTemplate": SEARCH_CONSOLE_URI,
        "openai/widgetAccessible": true,
        "openai/toolInvocation/invoking": "Opening Search Channels Console",
        "openai/toolInvocation/invoked": "Search Channels Console ready",
      },
    },
    async () => {
      const payload = createConsoleState();
      return {
        structuredContent: payload as unknown as Record<string, unknown>,
        content: [
          {
            type: "text",
            text: `Opened Search Channels Console ${PLUGIN_VERSION}. View provider usage, balances and local search activity.`,
          },
        ],
      };
    }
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
      _meta: {
        "openai/widgetAccessible": true,
      },
    },
    async () => {
      const channels = createSearchProviders().map((provider) => provider.status());
      const payload = {
        default_channels: [...DEFAULT_CHANNELS],
        channels,
        strategies: { ...STRATEGY_DESCRIPTIONS },
        guidance: [...SEARCH_GUIDANCE],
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
    "get_channel_usage",
    {
      title: "Get search channel usage",
      description:
        "Read provider balance and usage when the configured keys grant access. Keenable exposes organization balance and usage; Exa team credits require a Team Management service key. This tool never returns API key values.",
      inputSchema: {},
      outputSchema: usageOutputShape,
      annotations: {
        readOnlyHint: true,
        openWorldHint: true,
        destructiveHint: false,
      },
      _meta: {
        "openai/widgetAccessible": true,
      },
    },
    async () => {
      const payload = await getChannelUsage();
      return {
        structuredContent: payload as unknown as Record<string, unknown>,
        content: [{ type: "text", text: formatUsageText(payload) }],
      };
    }
  );

  server.registerTool(
    "get_search_activity",
    {
      title: "Read local search activity",
      description:
        "Read this installation's 30 UTC days of per-provider search calls. Daily counts cover both providers. Filters and pagination apply to the newest-first records only. No query text, account billing or keys.",
      inputSchema: activityInputShape,
      outputSchema: activityOutputShape,
      annotations: { readOnlyHint: true, openWorldHint: false, destructiveHint: false },
      _meta: { "openai/widgetAccessible": true },
    },
    async (input) => {
      try {
        const snapshot = await activity.read(input);
        const counts = DEFAULT_CHANNELS.map(id => {
          const calls = snapshot.daily.reduce((sum, day) => sum + day[id].calls, 0);
          return `${id}: ${calls}`;
        });
        return {
          structuredContent: snapshot,
          content: [{ type: "text", text: [
            `Local calls (30 days UTC): ${counts.join(", ")}. ${snapshot.total} matching records.`,
            ...snapshot.records.map(row => `${row.at} ${row.channel} ${row.strategy} ${row.success ? "valid response" : "failed"} ${row.results} provider results, ${row.elapsed_ms} ms`),
            ...(snapshot.incomplete ? ["Some call records could not be read."] : []),
          ].join("\n") }],
        };
      } catch {
        return { isError: true, content: [{ type: "text", text: "Could not read local search activity." }] };
      }
    }
  );

  server.registerTool(
    "get_search_strategy",
    {
      title: "Read the search strategy",
      description:
        "Return the read-only SKILL.md document that defines channel routing, search strategy, aggregation, citation, and error handling rules.",
      inputSchema: {},
      outputSchema: strategyOutputShape,
      annotations: {
        readOnlyHint: true,
        openWorldHint: false,
        destructiveHint: false,
      },
      _meta: {
        "openai/widgetAccessible": true,
      },
    },
    async () => {
      const payload = await getSearchStrategyDocument();
      return {
        structuredContent: payload as unknown as Record<string, unknown>,
        content: [{ type: "text", text: payload.content }],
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
      _meta: {
        "openai/widgetAccessible": true,
      },
    },
    async (input) => {
      const response = await searchAcrossChannels(input, undefined, activity.record);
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
