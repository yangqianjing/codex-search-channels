import test from "node:test";
import assert from "node:assert/strict";
import type { ActivityRecord } from "../src/activity.js";
import { searchAcrossChannels } from "../src/search.js";
import type {
  ChannelId,
  ChannelStatus,
  ProviderSearchResponse,
  SearchInput,
  SearchProvider,
  SearchStrategy,
} from "../src/types.js";

interface FakeProvider extends SearchProvider {
  calls: number;
}

function fakeProvider(options: {
  id: ChannelId;
  available?: boolean;
  configured?: boolean;
  results?: ProviderSearchResponse["results"];
  rejects?: boolean;
}): FakeProvider {
  const {
    id,
    available = true,
    configured = available,
    results = [],
    rejects = false,
  } = options;

  const provider: FakeProvider = {
    id,
    label: id,
    calls: 0,
    status(): ChannelStatus {
      return {
        id,
        label: id,
        available,
        configured,
        auth_mode: id === "keenable" && !configured ? "public" : "api_key",
        strategies: { fast: "fast", balanced: "base", deep: "deep" },
        limitations: [],
      };
    },
    async search(
      _input: SearchInput,
      _context: { maxResults: number; strategy: SearchStrategy }
    ): Promise<ProviderSearchResponse> {
      provider.calls += 1;
      if (rejects) throw new Error(`${id} failed`);
      return {
        channel: id,
        applied_mode: "base",
        results,
        warnings: [],
      };
    },
  };

  return provider;
}

test("strict mode does not call or substitute channels", async () => {
  const exa = fakeProvider({ id: "exa", available: false });
  const keenable = fakeProvider({
    id: "keenable",
    results: [{ title: "K", url: "https://k.example", snippet: "K" }],
  });

  const response = await searchAcrossChannels(
    {
      query: "test",
      channels: ["exa"],
      channel_mode: "strict",
    },
    [exa, keenable]
  );

  assert.deepEqual(response.results, []);
  assert.deepEqual(response.channels_attempted, []);
  assert.equal(response.errors[0]?.code, "missing_api_key");
  assert.equal(exa.calls, 0);
  assert.equal(keenable.calls, 0);
});

test("preferred mode falls back when the primary returns nothing", async () => {
  const exa = fakeProvider({ id: "exa", available: false });
  const keenable = fakeProvider({
    id: "keenable",
    results: [{ title: "Keenable result", url: "https://k.example", snippet: "K" }],
  });

  const response = await searchAcrossChannels(
    {
      query: "test",
      channels: ["exa"],
      channel_mode: "preferred",
    },
    [exa, keenable]
  );

  assert.equal(response.results[0]?.title, "Keenable result");
  assert.deepEqual(response.channels_attempted, ["keenable"]);
  assert.equal(response.warnings.some((warning) => warning.code === "fallback_used"), true);
});

test("strict multi-channel search returns partial results when one provider fails", async () => {
  const exa = fakeProvider({ id: "exa", rejects: true });
  const keenable = fakeProvider({
    id: "keenable",
    results: [{ title: "Keenable result", url: "https://k.example", snippet: "K" }],
  });

  const response = await searchAcrossChannels(
    {
      query: "test",
      channels: ["exa", "keenable"],
      channel_mode: "strict",
    },
    [exa, keenable]
  );

  assert.equal(response.results.length, 1);
  assert.equal(response.errors[0]?.channel, "exa");
  assert.deepEqual(response.channels_used, ["keenable"]);
});

test("defaults to both Exa and Keenable", async () => {
  const exa = fakeProvider({
    id: "exa",
    results: [{ title: "Exa result", url: "https://exa.example", snippet: "E" }],
  });
  const keenable = fakeProvider({
    id: "keenable",
    results: [{ title: "Keenable result", url: "https://k.example", snippet: "K" }],
  });

  const response = await searchAcrossChannels({ query: "test" }, [exa, keenable]);

  assert.deepEqual(response.request.channels_requested, ["exa", "keenable"]);
  assert.deepEqual(response.channels_used, ["exa", "keenable"]);
  assert.equal(exa.calls, 1);
  assert.equal(keenable.calls, 1);
});

test("search records every attempted provider but never skipped sources", async () => {
  const exa = fakeProvider({ id: "exa", results: [{ title: "E", url: "https://e.example", snippet: "E" }] });
  const keenable = fakeProvider({ id: "keenable", rejects: true });
  const records: ActivityRecord[] = [];
  const response = await searchAcrossChannels({ query: "private phrase" }, [exa, keenable], async record => {
    records.push(record);
  });
  assert.deepEqual(records.map(record => [record.channel, record.success, record.results]), [
    ["exa", true, 1], ["keenable", false, 0],
  ]);
  assert.ok(records.every(record => record.elapsed_ms >= 0 && record.strategy === "balanced"));
  assert.equal(JSON.stringify(records).includes("private phrase"), false);
  assert.deepEqual(response.channels_attempted, ["exa", "keenable"]);
});

test("preflight failures do not record a provider call", async () => {
  const exa = fakeProvider({ id: "exa", available: false });
  const keenable = fakeProvider({ id: "keenable", available: true });
  const records: ActivityRecord[] = [];
  const response = await searchAcrossChannels({ query: "test", channels: ["exa"], channel_mode: "strict" },
    [exa, keenable], async record => { records.push(record); });
  assert.deepEqual(records, []);
  assert.deepEqual(response.channels_attempted, []);
});

test("an empty primary and a successful fallback are each recorded once", async () => {
  const providers = [
    fakeProvider({ id: "exa" }),
    fakeProvider({ id: "keenable", results: [{ title: "item", url: "https://example.test/", snippet: "item" }] }),
  ];
  const records: ActivityRecord[] = [];
  await searchAcrossChannels({ query: "test", channels: ["exa"], channel_mode: "preferred" },
    providers, async record => { records.push(record); });
  assert.deepEqual(records.map(row => [row.channel, row.success, row.results]), [
    ["exa", true, 0], ["keenable", true, 1],
  ]);
});

test("failed logging cannot turn a successful search into a provider failure", async () => {
  const provider = fakeProvider({ id: "exa" });
  const response = await searchAcrossChannels({ query: "test", channels: ["exa"] }, [provider], async () => {
    throw new Error("private storage path");
  });
  assert.deepEqual(response.channels_used, ["exa"]);
  assert.deepEqual(response.errors, []);
  assert.equal(response.warnings[0]?.code, "activity_write_failed");
  assert.doesNotMatch(JSON.stringify(response.warnings), /private storage path/);
});
