import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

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
  console.log(`Tools: ${tools.tools.map((tool) => tool.name).join(", ")}`);

  const channels = await client.callTool({
    name: "list_search_channels",
    arguments: {},
  });
  console.log("\nChannels:");
  console.log(channels.content?.[0]?.text ?? JSON.stringify(channels.structuredContent, null, 2));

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
