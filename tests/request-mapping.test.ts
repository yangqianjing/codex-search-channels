import test from "node:test";
import assert from "node:assert/strict";
import { buildExaRequest } from "../src/providers/exa.js";
import { buildKeenableRequest } from "../src/providers/keenable.js";
import type { SearchInput } from "../src/types.js";

const baseInput: SearchInput = {
  query: "latest Codex plugin docs",
  include_domains: ["developers.openai.com"],
  exclude_domains: ["old.example.com"],
  published_after: "2026-01-01",
  objective: "Find current official documentation.",
};

test("maps the deep strategy to Exa deep search with highlights", () => {
  const request = buildExaRequest(baseInput, 8, "deep");
  assert.equal(request.type, "deep");
  assert.equal(request.numResults, 8);
  assert.deepEqual(request.includeDomains, ["developers.openai.com"]);
  assert.deepEqual(request.excludeDomains, ["old.example.com"]);
  assert.equal(request.startPublishedDate, "2026-01-01T00:00:00.000Z");
  assert.equal(request.objective, "Find current official documentation.");
  assert.deepEqual(request.contents, { highlights: { maxCharacters: 4_000 } });
});

test("maps fast Keenable search to realtime and handles multiple domains", () => {
  const input: SearchInput = {
    ...baseInput,
    include_domains: ["developers.openai.com", "github.com/openai"],
  };
  const request = buildKeenableRequest(input, 5, "fast");

  assert.equal(request.mode, "realtime");
  assert.equal(request.max_results, 5);
  assert.equal(
    request.query,
    "latest Codex plugin docs site:developers.openai.com OR site:github.com/openai"
  );
  assert.equal(request.site, undefined);
  assert.deepEqual(request.exclude_domains, ["old.example.com"]);
});

test("uses Keenable's single-site parameter when exactly one domain is supplied", () => {
  const request = buildKeenableRequest(baseInput, 5, "balanced");
  assert.equal(request.site, "developers.openai.com");
});
