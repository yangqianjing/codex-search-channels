import test from "node:test";
import assert from "node:assert/strict";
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
