import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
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
  const html = await readFile(new URL("../ui/search-console.html", import.meta.url), "utf8");
  const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(
    (match) => match[1] ?? ""
  );

  assert.equal(scripts.length, 1);
  await transform(scripts[0] ?? "", { loader: "js", format: "esm" });
  for (const required of [
    "ui/initialize",
    "ui/notifications/tool-result",
    "tools/call",
    "id=\"language-en\"",
    "id=\"language-zh\"",
    "function applyLanguage()",
    "const ZH_TEXT =",
    "Search Channels 控制台",
  ]) {
    assert.equal(html.includes(required), true, `Missing ${required}`);
  }
  assert.equal(/<script[^>]+src=/i.test(html), false);
  assert.equal(html.includes("localStorage"), false);
  assert.equal(html.includes("sessionStorage"), false);
});
