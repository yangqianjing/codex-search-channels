import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const CONSOLE_URI = "ui://search-channels/console-v3.html";
const CONSOLE_MIME_TYPE = "text/html;profile=mcp-app";
const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const serverPath = join(root, "plugins", "search-channels", "dist", "server.mjs");
const packageManifest = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
const query = process.argv.slice(2).join(" ").trim() || "OpenAI Codex plugin MCP";
const env = Object.fromEntries(
  Object.entries(process.env).filter(([, value]) => typeof value === "string")
);

const transport = new StdioClientTransport({
  command: process.execPath,
  args: [serverPath],
  cwd: root,
  env,
});

const client = new Client({ name: "search-channels-smoke", version: packageManifest.version });
await client.connect(transport);

try {
  const tools = await client.listTools();
  const toolNames = tools.tools.map((tool) => tool.name);
  console.log(`Tools: ${toolNames.join(", ")}`);
  const consoleTool = tools.tools.find((tool) => tool.name === "open_search_console");
  if (!consoleTool) {
    throw new Error("open_search_console is not registered.");
  }
  if (consoleTool._meta?.ui?.resourceUri !== CONSOLE_URI) {
    throw new Error("open_search_console is not linked to the Search Console resource.");
  }
  const entrypoints = consoleTool._meta?.["openai/ui"]?.entrypoints || [];
  if (!entrypoints.some((entrypoint) => entrypoint.type === "global")) {
    throw new Error("open_search_console does not expose a global sidebar entrypoint.");
  }
  if (consoleTool._meta?.["openai/ui"]?.preferredModelDisplayMode !== "fullscreen") {
    throw new Error("open_search_console is not configured to open fullscreen.");
  }

  const usageTool = tools.tools.find((tool) => tool.name === "get_channel_usage");
  if (!usageTool) {
    throw new Error("get_channel_usage is not registered.");
  }
  const activity = await client.callTool({ name: "get_search_activity", arguments: { limit: 3 } });
  if (activity.isError || !Array.isArray(activity.structuredContent?.daily) || !Array.isArray(activity.structuredContent?.records)) {
    throw new Error("get_search_activity returned an unexpected snapshot.");
  }
  console.log(`\nLocal activity: ${activity.structuredContent.total} records, ${activity.structuredContent.daily.length} UTC days`);
  const resources = await client.listResources();
  const consoleResource = resources.resources.find((resource) => resource.uri === CONSOLE_URI);
  console.log(`\nConsole resource: ${consoleResource?.name ?? "missing"}`);
  if (!consoleResource || consoleResource.mimeType !== CONSOLE_MIME_TYPE) {
    throw new Error("Search Console MCP App resource is missing or has the wrong MIME type.");
  }
  const resourceUiMeta = consoleResource._meta?.["openai/ui"];
  if (resourceUiMeta?.preferredDisplayMode !== "fullscreen") {
    throw new Error("Search Console resource does not prefer fullscreen display.");
  }
  if (!resourceUiMeta?.availableDisplayModes?.includes("fullscreen")) {
    throw new Error("Search Console resource does not advertise fullscreen display.");
  }

  const resource = await client.readResource({ uri: CONSOLE_URI });
  const html = resource.contents[0]?.text;
  if (
    typeof html !== "string" ||
    !html.includes("ui/initialize") ||
    !html.includes("tools/call") ||
    !html.includes("language-en") ||
    !html.includes("language-zh") ||
    !html.includes("Search Channels 控制台")
  ) {
    throw new Error("Search Console HTML does not contain the expected bridge or bilingual interface.");
  }

  const consoleResult = await client.callTool({
    name: "open_search_console",
    arguments: {},
  });
  console.log("\nConsole initial state:");
  console.log(
    consoleResult.content?.[0]?.text ??
      JSON.stringify(consoleResult.structuredContent, null, 2)
  );
  if (consoleResult.isError) throw new Error("open_search_console returned an error.");

  const channels = await client.callTool({
    name: "list_search_channels",
    arguments: {},
  });
  console.log("\nChannels:");
  console.log(channels.content?.[0]?.text ?? JSON.stringify(channels.structuredContent, null, 2));

  const usage = await client.callTool({
    name: "get_channel_usage",
    arguments: {},
  });
  console.log("\nUsage:");
  console.log(usage.content?.[0]?.text ?? JSON.stringify(usage.structuredContent, null, 2));
  if (usage.isError) throw new Error("get_channel_usage returned an error.");
  const strategy = await client.callTool({
    name: "get_search_strategy",
    arguments: {},
  });
  const strategyText = strategy.content?.[0]?.text ?? "";
  console.log("\nStrategy:");
  console.log(`Loaded ${strategyText.length} characters; dual-channel rules present: ${strategyText.includes("Default dual-channel behavior")}`);
  if (strategy.isError || !strategyText.includes("Default dual-channel behavior")) {
    throw new Error("get_search_strategy did not return the expected SKILL.md document.");
  }
  const search = await client.callTool({
    name: "search_web",
    arguments: {
      query,
      channel_mode: "strict",
      strategy: "balanced",
      max_results: 3,
    },
  });
  console.log("\nSearch:");
  console.log(search.content?.[0]?.text ?? JSON.stringify(search.structuredContent, null, 2));
  if (search.isError) process.exitCode = 1;
} finally {
  await client.close();
}
