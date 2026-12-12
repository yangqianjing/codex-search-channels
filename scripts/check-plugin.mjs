import { readFile, stat } from "node:fs/promises";
import { join } from "node:path";

const root = process.cwd();
const pluginRoot = join(root, "plugins", "search-channels");
const required = [
  "plugin.json",
  "mcp.json",
  ".mcp.json",
  ".codex-plugin/plugin.json",
  "dist/server.mjs",
  "ui/search-console.html",
  "assets/icon.svg",
  "assets/icon-dark.svg",
  "skills/search-router/SKILL.md",
  "README.md",
  "LICENSE",
];

for (const relativePath of required) {
  const fullPath = join(pluginRoot, relativePath);
  const info = await stat(fullPath).catch(() => undefined);
  if (!info?.isFile()) throw new Error(`Missing plugin file: ${relativePath}`);
  if (relativePath === "dist/server.mjs" && info.size < 50_000) {
    throw new Error("Bundled MCP server looks unexpectedly small; run npm run build.");
  }
}

const packageManifest = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
const version = packageManifest.version;
const manifest = JSON.parse(await readFile(join(pluginRoot, "plugin.json"), "utf8"));
if (manifest.$schema !== "https://agent-plugins.org/schemas/1.0.0/plugin.schema.json") {
  throw new Error("plugin.json does not declare the Agent Plugins 1.0.0 schema.");
}
if (manifest.name !== "search-channels") throw new Error("Unexpected plugin name.");
if (manifest.version !== version) {
  throw new Error("plugin.json version does not match package.json.");
}
const openaiInterface = manifest.extensions?.["com.openai"]?.interface;
if (manifest.extensions?.["com.openai"]?.requires_local_executor !== true) {
  throw new Error("plugin.json must declare a local executor for the Codex app.");
}
if (openaiInterface?.logo !== "./assets/icon.svg" || openaiInterface?.logoDark !== "./assets/icon-dark.svg") {
  throw new Error("plugin.json must declare light and dark sidebar icons.");
}

const mcp = JSON.parse(await readFile(join(pluginRoot, "mcp.json"), "utf8"));
const server = mcp.mcpServers?.["search-channels"];
if (!server || server.type !== "stdio") throw new Error("search-channels must use stdio.");
if (server.command !== "node") throw new Error("The MCP server must launch with node.");
if (!Array.isArray(server.args) || !server.args.includes("${PLUGIN_ROOT}/dist/server.mjs")) {
  throw new Error("mcp.json must launch the bundled server from PLUGIN_ROOT.");
}

const codexManifest = JSON.parse(
  await readFile(join(pluginRoot, ".codex-plugin", "plugin.json"), "utf8")
);
if (codexManifest.name !== "search-channels") {
  throw new Error("The Codex compatibility manifest has an unexpected name.");
}
if (codexManifest.version !== version) {
  throw new Error("The Codex compatibility manifest version does not match package.json.");
}
if (codexManifest.skills !== "./skills/" || codexManifest.mcpServers !== "./.mcp.json") {
  throw new Error("The Codex compatibility manifest does not point at skills and .mcp.json.");
}
if (codexManifest.requires_local_executor !== true) {
  throw new Error("The Codex compatibility manifest must require a local executor.");
}
if (codexManifest.interface?.logo !== "./assets/icon.svg" || codexManifest.interface?.logoDark !== "./assets/icon-dark.svg") {
  throw new Error("The Codex compatibility manifest must declare sidebar icons.");
}

const codexMcp = JSON.parse(await readFile(join(pluginRoot, ".mcp.json"), "utf8"));
const codexServer = codexMcp.mcpServers?.["search-channels"];
if (!codexServer || codexServer.command !== "node") {
  throw new Error("The Codex compatibility MCP config is invalid.");
}
for (const envName of ["EXA_API_KEY", "EXA_SERVICE_KEY", "KEENABLE_API_KEY"]) {
  if (!codexServer.env_vars?.includes(envName)) {
    throw new Error(`The Codex MCP config must forward ${envName}.`);
  }
}

const marketplace = JSON.parse(
  await readFile(join(root, ".agents", "plugins", "marketplace.json"), "utf8")
);
if (marketplace.name !== "search-channels") {
  throw new Error("The repository marketplace must be named search-channels.");
}
if (marketplace.interface?.displayName !== "Search Channels") {
  throw new Error("The repository marketplace needs a user-facing display name.");
}
const entry = marketplace.plugins?.find((plugin) => plugin.name === "search-channels");
if (!entry || entry.source?.source !== "local" || entry.source?.path !== "./plugins/search-channels") {
  throw new Error("The repo marketplace does not point at the plugin directory.");
}

const dist = await readFile(join(pluginRoot, "dist/server.mjs"), "utf8");
if (!dist.startsWith("#!/usr/bin/env node")) throw new Error("Bundled server has no shebang.");

if (
  !dist.includes("open_search_console") ||
  !dist.includes("get_channel_usage") ||
  !dist.includes("get_search_strategy") ||
  !dist.includes("text/html;profile=mcp-app") ||
  !dist.includes("openai/ui") ||
  !dist.includes("preferredDisplayMode") ||
  !dist.includes("entrypoints")
) {
  throw new Error("Bundled server does not expose the Search Console MCP App sidebar entrypoint.");
}

const sourceConsoleHtml = await readFile(join(root, "ui", "search-console.html"), "utf8");
if (!sourceConsoleHtml.includes(`const VISUAL_VERSION = "${version}";`)) {
  throw new Error("Search Console visual version does not match package.json.");
}
if (!sourceConsoleHtml.includes(`id="version-label">v${version}<`)) {
  throw new Error("Search Console header version label is stale.");
}
if (!sourceConsoleHtml.includes(`id="footer-version">v${version}<`)) {
  throw new Error("Search Console footer version label is stale.");
}
const consoleHtml = await readFile(join(pluginRoot, "ui/search-console.html"), "utf8");
for (const requiredSnippet of [
  "ui/initialize",
  "ui/notifications/tool-result",
  "tools/call",
  "search_web",
  "list_search_channels",
  "get_channel_usage",
  "get_search_strategy",
  "strategy-panel",
  "usage-today",
  "language-en",
  "language-zh",
  "Search Channels 控制台",
]) {
  if (!consoleHtml.includes(requiredSnippet)) {
    throw new Error(`Search Console HTML is missing required bridge snippet: ${requiredSnippet}`);
  }
}
if (consoleHtml !== sourceConsoleHtml) {
  throw new Error("Packaged Search Console HTML is stale; run npm run build.");
}
if (/<script[^>]+src=/i.test(consoleHtml)) {
  throw new Error("Search Console HTML must not load external scripts.");
}

const packagedStrategy = await readFile(join(pluginRoot, "ui", "search-strategy.md"), "utf8");
const skillStrategy = await readFile(join(pluginRoot, "skills", "search-router", "SKILL.md"), "utf8");
if (packagedStrategy !== skillStrategy || !packagedStrategy.includes("Default dual-channel behavior")) {
  throw new Error("Packaged search-strategy.md is stale or missing the router document.");
}
const versionSource = await readFile(join(root, "src", "version.ts"), "utf8");
if (!versionSource.includes(`PLUGIN_VERSION = "${version}"`)) {
  throw new Error("MCP server version does not match package.json.");
}

const checkedFiles = [
  join(pluginRoot, "plugin.json"),
  join(pluginRoot, "mcp.json"),
  join(pluginRoot, ".mcp.json"),
  join(pluginRoot, ".codex-plugin", "plugin.json"),
  join(pluginRoot, "skills", "search-router", "SKILL.md"),
  join(root, "src", "providers", "exa.ts"),
  join(root, "src", "providers", "keenable.ts"),
];
for (const file of checkedFiles) {
  const contents = await readFile(file, "utf8");
  if (/EXA_API_KEY\s*=\s*["'][^"']+["']/i.test(contents)) {
    throw new Error(`Possible committed Exa key in ${file}`);
  }
  if (/KEENABLE_API_KEY\s*=\s*["'][^"']+["']/i.test(contents)) {
    throw new Error(`Possible committed Keenable key in ${file}`);
  }
}

console.log(`Plugin validation passed for version ${version}.`);
