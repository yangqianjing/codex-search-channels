import test from "node:test";
import assert from "node:assert/strict";
import { mergeSearchResults, normalizeUrlForDedup } from "../src/results.js";
import type { ProviderSearchResponse } from "../src/types.js";

test("normalizeUrlForDedup removes fragments, tracking parameters, www, and trailing slashes", () => {
  assert.equal(
    normalizeUrlForDedup(
      "https://www.Example.com/docs/?utm_source=newsletter&b=2&a=1#section"
    ),
    "https://example.com/docs?a=1&b=2"
  );
});

test("mergeSearchResults interleaves channels, deduplicates URLs, and preserves provenance", () => {
  const responses: ProviderSearchResponse[] = [
    {
      channel: "exa",
      applied_mode: "auto",
      warnings: [],
      results: [
        { title: "A", url: "https://a.example/page", snippet: "A" },
        {
          title: "Shared",
          url: "https://shared.example/page?utm_source=exa",
          snippet: "short",
        },
      ],
    },
    {
      channel: "keenable",
      applied_mode: "pro",
      warnings: [],
      results: [
        { title: "B", url: "https://b.example/page", snippet: "B" },
        {
          title: "Shared duplicate",
          url: "https://shared.example/page",
          snippet: "a longer snippet from Keenable",
        },
      ],
    },
  ];

  const merged = mergeSearchResults(responses, 3);

  assert.equal(merged.length, 3);
  assert.deepEqual(merged.map((item) => item.title), ["A", "B", "Shared"]);
  assert.deepEqual(merged[0]?.channels, ["exa"]);
  assert.deepEqual(merged[1]?.channels, ["keenable"]);
  assert.deepEqual(merged[2]?.channels, ["exa", "keenable"]);
  assert.equal(merged[2]?.snippet, "a longer snippet from Keenable");
});
