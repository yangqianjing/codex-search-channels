import { parseArgs } from "node:util";
import { activity } from "./activity.js";
import { searchAcrossChannels } from "./search.js";
import {
  CHANNEL_IDS,
  CHANNEL_MODES,
  SEARCH_STRATEGIES,
  type ChannelId,
  type ChannelMode,
  type SearchInput,
  type SearchStrategy,
} from "./types.js";

function stringValue(value: string | boolean | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function stringArray(value: string | boolean | string[] | undefined): string[] {
  if (Array.isArray(value)) return value.filter((item): item is string => typeof item === "string");
  return typeof value === "string" ? [value] : [];
}

function parseChannels(value: string | boolean | string[] | undefined): ChannelId[] | undefined {
  const raw = stringValue(value);
  if (!raw) return undefined;
  const channels = raw.split(",").map((item) => item.trim()).filter(Boolean);
  const invalid = channels.filter((channel) => !CHANNEL_IDS.includes(channel as ChannelId));
  if (invalid.length > 0) {
    throw new Error(`Unknown channel(s): ${invalid.join(", ")}. Use exa, keenable, or exa,keenable.`);
  }
  return channels as ChannelId[];
}

const parsed = parseArgs({
  allowPositionals: true,
  options: {
    query: { type: "string" },
    channels: { type: "string" },
    mode: { type: "string" },
    strategy: { type: "string" },
    "max-results": { type: "string" },
    "include-domain": { type: "string", multiple: true },
    "exclude-domain": { type: "string", multiple: true },
    after: { type: "string" },
    before: { type: "string" },
    objective: { type: "string" },
  },
});

const query = stringValue(parsed.values.query) ?? parsed.positionals.join(" ").trim();
if (!query) {
  console.error(
    'Usage: npm run search -- "your query" [--channels exa,keenable] [--strategy balanced]'
  );
  process.exit(2);
}

const mode = stringValue(parsed.values.mode) ?? "strict";
if (!CHANNEL_MODES.includes(mode as ChannelMode)) {
  throw new Error(`Invalid --mode: ${mode}`);
}

const strategy = stringValue(parsed.values.strategy) ?? "balanced";
if (!SEARCH_STRATEGIES.includes(strategy as SearchStrategy)) {
  throw new Error(`Invalid --strategy: ${strategy}`);
}

const maxResultsRaw = stringValue(parsed.values["max-results"]);
const maxResults = maxResultsRaw ? Number(maxResultsRaw) : undefined;
if (maxResults !== undefined && !Number.isFinite(maxResults)) {
  throw new Error(`Invalid --max-results: ${maxResultsRaw}`);
}

const channels = parseChannels(parsed.values.channels);
const input: SearchInput = {
  query,
  ...(channels ? { channels } : {}),
  channel_mode: mode as ChannelMode,
  strategy: strategy as SearchStrategy,
  ...(maxResults !== undefined ? { max_results: maxResults } : {}),
  ...(stringArray(parsed.values["include-domain"]).length
    ? { include_domains: stringArray(parsed.values["include-domain"]) }
    : {}),
  ...(stringArray(parsed.values["exclude-domain"]).length
    ? { exclude_domains: stringArray(parsed.values["exclude-domain"]) }
    : {}),
  ...(stringValue(parsed.values.after) ? { published_after: stringValue(parsed.values.after) } : {}),
  ...(stringValue(parsed.values.before)
    ? { published_before: stringValue(parsed.values.before) }
    : {}),
  ...(stringValue(parsed.values.objective) ? { objective: stringValue(parsed.values.objective) } : {}),
};

const response = await searchAcrossChannels(input, undefined, activity.record);
console.log(JSON.stringify(response, null, 2));
if (response.results.length === 0) process.exitCode = 1;
