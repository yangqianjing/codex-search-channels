import type {
  ChannelId,
  ProviderSearchResponse,
  UnifiedSearchResult,
} from "./types.js";

const TRACKING_PARAMETERS = new Set([
  "fbclid",
  "gclid",
  "mc_cid",
  "mc_eid",
  "ref",
  "ref_src",
  "source",
  "spm",
]);

function shouldDropParameter(name: string): boolean {
  const normalized = name.toLowerCase();
  return normalized.startsWith("utm_") || TRACKING_PARAMETERS.has(normalized);
}

export function normalizeUrlForDedup(value: string): string {
  try {
    const url = new URL(value);
    url.hash = "";
    url.hostname = url.hostname.toLowerCase().replace(/^www\./, "");

    for (const name of [...url.searchParams.keys()]) {
      if (shouldDropParameter(name)) url.searchParams.delete(name);
    }

    url.searchParams.sort();
    url.pathname = url.pathname.replace(/\/+$/, "") || "/";
    return url.toString();
  } catch {
    return value.trim();
  }
}

function mergeChannel(channels: ChannelId[], channel: ChannelId): ChannelId[] {
  return channels.includes(channel) ? channels : [...channels, channel];
}

function pickLongerSnippet(current: string, candidate: string): string {
  return candidate.length > current.length ? candidate : current;
}

export function mergeSearchResults(
  responses: ProviderSearchResponse[],
  maxResults: number
): UnifiedSearchResult[] {
  const queues = responses.map((response) => ({
    channel: response.channel,
    results: response.results,
  }));
  const maxQueueLength = Math.max(0, ...queues.map((queue) => queue.results.length));
  const merged: UnifiedSearchResult[] = [];
  const byUrl = new Map<string, UnifiedSearchResult>();

  for (let index = 0; index < maxQueueLength; index += 1) {
    for (const queue of queues) {
      const item = queue.results[index];
      if (!item) continue;

      const normalizedUrl = normalizeUrlForDedup(item.url);
      const existing = byUrl.get(normalizedUrl);
      if (existing) {
        existing.channels = mergeChannel(existing.channels, queue.channel);
        existing.snippet = pickLongerSnippet(existing.snippet, item.snippet);
        existing.published_at ??= item.published_at;
        existing.author ??= item.author;
        continue;
      }

      if (merged.length >= maxResults) continue;

      const result: UnifiedSearchResult = {
        ...item,
        channel: queue.channel,
        channels: [queue.channel],
        rank: merged.length + 1,
        provider_rank: index + 1,
      };
      byUrl.set(normalizedUrl, result);
      merged.push(result);
    }
  }

  return merged;
}

export function uniqueChannels(channels: ChannelId[]): ChannelId[] {
  return [...new Set(channels)];
}

export function combineWarnings(
  responses: Pick<ProviderSearchResponse, "warnings">[]
) {
  return responses.flatMap((response) => response.warnings);
}
