import test from "node:test";
import assert from "node:assert/strict";
import { transform } from "esbuild";
import { createConsoleState, SEARCH_CONSOLE_MIME_TYPE, SEARCH_CONSOLE_URI } from "../src/console.js";
import type {
  ChannelId,
  ChannelStatus,
  ProviderSearchResponse,
  SearchInput,
  SearchProvider,
  SearchStrategy,
} from "../src/types.js";

function fakeProvider(id: ChannelId, configured: boolean): SearchProvider {
  return {
    id,
    label: id === "exa" ? "Exa" : "Keenable",
    status(): ChannelStatus {
      return {
        id,
        label: id,
        available: configured,
        configured,
        auth_mode: id === "keenable" && !configured ? "public" : "api_key",
        strategies: { fast: "fast-mode", balanced: "balanced-mode", deep: "deep-mode" },
        limitations: [],
      };
    },
    async search(
      _input: SearchInput,
      _context: { maxResults: number; strategy: SearchStrategy }
    ): Promise<ProviderSearchResponse> {
      return { channel: id, applied_mode: "test", results: [], warnings: [] };
    },
  };
}

test("console state exposes defaults and channel status without secrets", () => {
  const state = createConsoleState([
    fakeProvider("exa", true),
    fakeProvider("keenable", false),
  ]);

  assert.deepEqual(state.defaults.channels, ["exa", "keenable"]);
  assert.equal(state.defaults.channel_mode, "strict");
  assert.equal(state.defaults.strategy, "balanced");
  assert.equal(state.defaults.max_results, 8);
  assert.equal(state.channels.length, 2);
  assert.equal(state.channels[0]?.configured, true);
  assert.equal(state.channels[1]?.auth_mode, "public");
  assert.equal(typeof state.generated_at, "string");
  assert.equal(/keen_[a-z0-9_-]{20,}/i.test(JSON.stringify(state)), false);
  assert.equal(/exa_[a-z0-9_-]{20,}/i.test(JSON.stringify(state)), false);
});

test("search console resource uses the MCP Apps MIME type and versioned URI", () => {
  assert.equal(SEARCH_CONSOLE_MIME_TYPE, "text/html;profile=mcp-app");
  assert.equal(SEARCH_CONSOLE_URI, "ui://search-channels/console-v2.html");
});

test("console HTML has a valid bridge and no external or persistent storage", async () => {
  const { renderConsole } = await import(new URL("../scripts/console.mjs", import.meta.url).href);
  const html: string = await renderConsole();
  const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(
    (match) => match[1] ?? ""
  );

  assert.equal(scripts.length, 1);
  await transform(scripts[0] ?? "", { loader: "js", format: "esm" });
  for (const required of [
    "ui/initialize",
    "ui/notifications/tool-result",
    "tools/call",
    'id="language-en"',
    'id="language-zh"',
    'id="search-query"',
    'id="filters-toggle"',
    'id="drawer"',
    'id="result-source"',
    "get_channel_usage",
    "get_search_strategy",
    "data-i18n",
    "Search Channels 控制台",
  ]) {
    assert.equal(html.includes(required), true, `Missing ${required}`);
  }
  assert.match(html, /<style>[\s\S]*prefers-reduced-motion/);
  assert.doesNotMatch(html, /<!-- console:|{{version}}|<script[^>]+src=|<link[^>]+stylesheet|@import\s/i);
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(ids.length, new Set(ids).size, "Console IDs are unique");
  assert.equal(html.includes("localStorage"), false);
  assert.equal(html.includes("sessionStorage"), false);
});

const model = import(new URL("../ui/model.js", import.meta.url).href);

test("console translates form fields to search arguments without silently dropping excess domains", async () => {
  const { readConfig, validate } = await model;
  const fields = new URLSearchParams({
    query: "  API docs  ",
    channels: "exa",
    channel_mode: "strict",
    strategy: "balanced",
    max_results: "8",
    include_domains: " a.org，b.org/docs; a.org ",
    exclude_domains: "",
    published_after: "2026-12-10",
    published_before: "",
    objective: "  ",
  });
  fields.append("channels", "keenable");
  const input = readConfig(fields);
  assert.deepEqual(input, {
    query: "API docs",
    channels: ["exa", "keenable"],
    channel_mode: "strict",
    strategy: "balanced",
    max_results: 8,
    include_domains: ["a.org", "b.org/docs"],
    published_after: "2026-12-10",
  });
  assert.equal(validate(input), null);
  assert.equal(validate({ ...input, channels: [] })[0], "channels");
  assert.equal(validate({ ...input, published_before: "2026-12-09" })[0], "published_before");
  fields.set("include_domains", Array.from({ length: 21 }, (_, i) => `site${i}.org`).join(","));
  assert.equal(validate(readConfig(fields))[0], "include_domains");
});

test("console source filters preserve shared hits, fallback provenance and rank order", async () => {
  const { filterResults } = await model;
  const shared = { channels: ["exa", "keenable"], rank: 1 };
  const single = { channel: "keenable", rank: 2 };
  const other = { channels: ["exa"], rank: 3 };
  const results = [shared, single, other];
  assert.deepEqual(filterResults(results, "both"), [shared]);
  assert.deepEqual(filterResults(results, "exa"), [shared, other]);
  assert.deepEqual(filterResults(results, "keenable"), [shared, single]);
  assert.deepEqual(filterResults(results, "all"), [shared, single, other]);
});

test("console accepts only web links and never interprets a non-web result as a link", async () => {
  const { safeHttpUrl } = await model;
  assert.equal(safeHttpUrl("https://example.org/guide"), "https://example.org/guide");
  assert.equal(safeHttpUrl("file:///example.txt"), null);
  assert.equal(safeHttpUrl("not a link"), null);
});

test("console accepts partial results and recognizes errors in nested host responses", async () => {
  const { extractStructuredContent, extractIsError, isSearchPayload } =
    await import(new URL("../ui/bridge.js", import.meta.url).href);
  const payload = { results: [{ channel: "exa" }], errors: [{ channel: "keenable" }] };
  const raw = { toolResult: { isError: true, structuredContent: payload } };
  assert.equal(extractIsError(raw), true);
  assert.equal(isSearchPayload(extractStructuredContent(raw)), true);
  assert.deepEqual(extractStructuredContent({ result: { content: [{ type: "text", text: JSON.stringify(payload) }] } }), payload);
});
