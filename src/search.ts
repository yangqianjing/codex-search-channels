import {
  DEFAULT_CHANNELS,
  DEFAULT_CHANNEL_MODE,
  DEFAULT_MAX_RESULTS,
  DEFAULT_STRATEGY,
  MAX_RESULTS,
  type ChannelId,
  type ChannelMode,
  type SearchErrorInfo,
  type SearchInput,
  type SearchProvider,
  type SearchResponse,
  type SearchStrategy,
  type SearchWarning,
} from "./types.js";
import type { ActivityRecord } from "./activity.js";
import { ExaProvider } from "./providers/exa.js";
import { KeenableProvider } from "./providers/keenable.js";
import { ProviderError, toSearchError } from "./errors.js";
import { describeMissingKey } from "./config.js";
import {
  combineWarnings,
  mergeSearchResults,
  uniqueChannels,
} from "./results.js";

export function createSearchProviders(): SearchProvider[] {
  return [new ExaProvider(), new KeenableProvider()];
}

function clampMaxResults(value: number | undefined): number {
  if (!Number.isFinite(value)) return DEFAULT_MAX_RESULTS;
  return Math.max(1, Math.min(MAX_RESULTS, Math.trunc(value as number)));
}

function cleanDomains(domains: string[] | undefined): string[] {
  return uniqueStrings((domains ?? []).map((domain) => domain.trim()).filter(Boolean));
}

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)];
}

function uniqueWarnings(warnings: SearchWarning[]): SearchWarning[] {
  const seen = new Set<string>();
  return warnings.filter((warning) => {
    const key = `${warning.channel ?? ""}\u0000${warning.code}\u0000${warning.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function createFailureResponse(params: {
  input: SearchInput;
  requested: ChannelId[];
  channelMode: ChannelMode;
  strategy: SearchStrategy;
  maxResults: number;
  includeDomains: string[];
  excludeDomains: string[];
  errors: SearchErrorInfo[];
  warnings?: SearchWarning[];
  startedAt: number;
}): SearchResponse {
  return {
    query: params.input.query.trim(),
    request: {
      channels_requested: params.requested,
      channel_mode: params.channelMode,
      strategy: params.strategy,
      max_results: params.maxResults,
      include_domains: params.includeDomains,
      exclude_domains: params.excludeDomains,
      ...(params.input.published_after
        ? { published_after: params.input.published_after }
        : {}),
      ...(params.input.published_before
        ? { published_before: params.input.published_before }
        : {}),
    },
    channels_attempted: [],
    channels_used: [],
    strategy_applied: {},
    results: [],
    errors: params.errors,
    warnings: params.warnings ?? [],
    elapsed_ms: Date.now() - params.startedAt,
  };
}

export async function searchAcrossChannels(
  rawInput: SearchInput,
  providers: SearchProvider[] = createSearchProviders(),
  record?: (call: ActivityRecord) => Promise<void>
): Promise<SearchResponse> {
  const startedAt = Date.now();
  const input: SearchInput = { ...rawInput, query: rawInput.query.trim() };
  if (!input.query) {
    throw new Error("The search query must not be empty.");
  }

  const requested = uniqueChannels(
    input.channels?.length ? input.channels : [...DEFAULT_CHANNELS]
  );
  const channelMode = input.channel_mode ?? DEFAULT_CHANNEL_MODE;
  const strategy = input.strategy ?? DEFAULT_STRATEGY;
  const maxResults = clampMaxResults(input.max_results);
  const includeDomains = cleanDomains(input.include_domains);
  const excludeDomains = cleanDomains(input.exclude_domains);
  const normalizedInput: SearchInput = {
    ...input,
    channels: requested,
    channel_mode: channelMode,
    strategy,
    max_results: maxResults,
    include_domains: includeDomains,
    exclude_domains: excludeDomains,
  };

  const byId = new Map(providers.map((provider) => [provider.id, provider]));
  const missingProviders = requested.filter((channel) => !byId.has(channel));
  if (missingProviders.length > 0) {
    const errors = missingProviders.map((channel) => ({
      channel,
      code: "channel_not_found",
      message: `Search channel ${channel} is not registered.`,
      retryable: false,
    }));
    return createFailureResponse({
      input: normalizedInput,
      requested,
      channelMode,
      strategy,
      maxResults,
      includeDomains,
      excludeDomains,
      errors,
      startedAt,
    });
  }

  const unavailable = requested.filter(
    (channel) => !byId.get(channel)?.status().available
  );

  if (channelMode === "strict" && unavailable.length > 0) {
    const errors = unavailable.map((channel) =>
      toSearchError(
        channel,
        new ProviderError(describeMissingKey(channel), { code: "missing_api_key" })
      )
    );
    return createFailureResponse({
      input: normalizedInput,
      requested,
      channelMode,
      strategy,
      maxResults,
      includeDomains,
      excludeDomains,
      errors,
      startedAt,
    });
  }

  const warnings: SearchWarning[] = [];
  const errors: SearchErrorInfo[] = [];
  const attempted: ChannelId[] = [];
  let responses: Awaited<ReturnType<SearchProvider["search"]>>[] = [];

  if (unavailable.length > 0) {
    for (const channel of unavailable) {
      errors.push(
        toSearchError(
          channel,
          new ProviderError(describeMissingKey(channel), { code: "missing_api_key" })
        )
      );
      warnings.push({
        channel,
        code: "channel_skipped",
        message: `${channel} is unavailable and was skipped.`,
      });
    }
  }

  const initialCandidates = requested
    .filter((channel) => !unavailable.includes(channel))
    .map((channel) => byId.get(channel))
    .filter((provider): provider is SearchProvider => Boolean(provider));

  // Count provider invocations, including fallback and empty responses, once each.
  async function attempt(provider: SearchProvider) {
    attempted.push(provider.id);
    const start = Date.now();
    let results: number | undefined;
    try {
      const response = await provider.search(normalizedInput, { maxResults, strategy });
      results = response.results.length;
      return response;
    } finally {
      const end = Date.now();
      try {
        await record?.({
          at: new Date(start).toISOString(), channel: provider.id, strategy,
          success: results !== undefined, results: results ?? 0, elapsed_ms: Math.max(0, end - start),
        });
      } catch {
        warnings.push({
          channel: provider.id, code: "activity_write_failed",
          message: "Could not save the local call record.",
        });
      }
    }
  }

  const settled = await Promise.allSettled(initialCandidates.map(attempt));

  for (let index = 0; index < settled.length; index += 1) {
    const result = settled[index];
    const provider = initialCandidates[index];
    if (!provider || !result) continue;

    if (result.status === "fulfilled") {
      responses.push(result.value);
    } else {
      errors.push(toSearchError(provider.id, result.reason));
    }
  }

  const initialResultCount = responses.reduce((sum, response) => sum + response.results.length, 0);
  const shouldFallback = channelMode === "preferred" && initialResultCount === 0;
  if (shouldFallback) {
    const fallbackCandidates = providers
      .filter((provider) => !attempted.includes(provider.id))
      .filter((provider) => provider.status().available);

    if (fallbackCandidates.length > 0) {
      warnings.push({
        code: "fallback_used",
        message: `Primary selection returned no results. Fallback channels: ${fallbackCandidates
          .map((provider) => provider.id)
          .join(", ")}.`,
      });

      const fallbackSettled = await Promise.allSettled(fallbackCandidates.map(attempt));

      for (let index = 0; index < fallbackSettled.length; index += 1) {
        const result = fallbackSettled[index];
        const provider = fallbackCandidates[index];
        if (!provider || !result) continue;
        if (result.status === "fulfilled") {
          responses.push(result.value);
        } else {
          errors.push(toSearchError(provider.id, result.reason));
        }
      }
    }
  }

  const results = mergeSearchResults(responses, maxResults);
  const strategyApplied: Partial<Record<ChannelId, string>> = {};
  for (const response of responses) {
    strategyApplied[response.channel] = response.applied_mode;
  }

  return {
    query: normalizedInput.query,
    request: {
      channels_requested: requested,
      channel_mode: channelMode,
      strategy,
      max_results: maxResults,
      include_domains: includeDomains,
      exclude_domains: excludeDomains,
      ...(normalizedInput.published_after
        ? { published_after: normalizedInput.published_after }
        : {}),
      ...(normalizedInput.published_before
        ? { published_before: normalizedInput.published_before }
        : {}),
    },
    channels_attempted: attempted,
    channels_used: responses.map((response) => response.channel),
    strategy_applied: strategyApplied,
    results,
    errors,
    warnings: uniqueWarnings([...warnings, ...combineWarnings(responses)]),
    elapsed_ms: Date.now() - startedAt,
  };
}
