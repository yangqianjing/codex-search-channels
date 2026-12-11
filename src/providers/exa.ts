import { ProviderError } from "../errors.js";
import type {
  ChannelStatus,
  ProviderSearchItem,
  ProviderSearchResponse,
  SearchInput,
  SearchProvider,
  SearchStrategy,
} from "../types.js";
import { readApiKey, timeoutForStrategy } from "../config.js";
import { requestJson } from "./http.js";
import { PLUGIN_VERSION } from "../version.js";

const EXA_SEARCH_URL = "https://api.exa.ai/search";

const MODE_BY_STRATEGY: Record<SearchStrategy, string> = {
  fast: "lite",
  balanced: "auto",
  deep: "deep",
};

interface ExaResult {
  title?: unknown;
  url?: unknown;
  publishedDate?: unknown;
  author?: unknown;
  highlights?: unknown;
  summary?: unknown;
  text?: unknown;
}

interface ExaResponse {
  requestId?: unknown;
  results?: unknown;
  notices?: unknown;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function compactSnippet(result: ExaResult): string {
  if (Array.isArray(result.highlights)) {
    const joined = result.highlights
      .map(asString)
      .filter((item): item is string => Boolean(item))
      .join("\n\n");
    if (joined) return joined.slice(0, 4_000);
  }

  const fallback = asString(result.summary) ?? asString(result.text) ?? "";
  return fallback.slice(0, 4_000);
}

function toExaDateBoundary(value: string, endOfDay: boolean): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
  return `${value}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}Z`;
}
export function buildExaRequest(
  input: SearchInput,
  maxResults: number,
  strategy: SearchStrategy
): Record<string, unknown> {
  const request: Record<string, unknown> = {
    query: input.query,
    type: MODE_BY_STRATEGY[strategy],
    numResults: maxResults,
    contents: {
      highlights: {
        maxCharacters: strategy === "deep" ? 4_000 : strategy === "balanced" ? 2_500 : 1_500,
      },
    },
  };

  if (input.include_domains?.length) request.includeDomains = input.include_domains;
  if (input.exclude_domains?.length) request.excludeDomains = input.exclude_domains;
  if (input.published_after) request.startPublishedDate = toExaDateBoundary(input.published_after, false);
  if (input.published_before) request.endPublishedDate = toExaDateBoundary(input.published_before, true);
  if (input.objective?.trim()) request.objective = input.objective.trim();

  return request;
}

export class ExaProvider implements SearchProvider {
  readonly id = "exa" as const;
  readonly label = "Exa";

  status(): ChannelStatus {
    const configured = Boolean(readApiKey("exa"));
    return {
      id: this.id,
      label: this.label,
      available: configured,
      configured,
      auth_mode: "api_key",
      strategies: MODE_BY_STRATEGY,
      limitations: configured
        ? []
        : ["Direct Exa API calls require EXA_API_KEY to be set before Codex starts."],
    };
  }

  async search(
    input: SearchInput,
    context: { maxResults: number; strategy: SearchStrategy }
  ): Promise<ProviderSearchResponse> {
    const apiKey = readApiKey("exa");
    if (!apiKey) {
      throw new ProviderError(
        "Exa is unavailable because EXA_API_KEY is not configured in the environment available to Codex.",
        { code: "missing_api_key" }
      );
    }

    const data = await requestJson<ExaResponse>({
      url: EXA_SEARCH_URL,
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "User-Agent": `codex-search-channels/${PLUGIN_VERSION}`,
      },
      body: buildExaRequest(input, context.maxResults, context.strategy),
      timeoutMs: timeoutForStrategy(context.strategy),
    });

    if (!Array.isArray(data.results)) {
      throw new ProviderError("Exa returned an unexpected response without a results array.", {
        code: "invalid_response",
        retryable: false,
      });
    }

    const results: ProviderSearchItem[] = [];
    for (const value of data.results) {
      if (!value || typeof value !== "object") continue;
      const item = value as ExaResult;
      const title = asString(item.title);
      const url = asString(item.url);
      if (!title || !url) continue;

      results.push({
        title,
        url,
        snippet: compactSnippet(item),
        ...(asString(item.publishedDate) ? { published_at: asString(item.publishedDate) } : {}),
        ...(asString(item.author) ? { author: asString(item.author) } : {}),
      });
    }

    return {
      channel: this.id,
      applied_mode: MODE_BY_STRATEGY[context.strategy],
      results,
      warnings: [],
    };
  }
}
