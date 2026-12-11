import { KEENABLE_TITLE, readApiKey, timeoutForStrategy } from "../config.js";
import { ProviderError } from "../errors.js";
import type {
  ChannelStatus,
  ProviderSearchItem,
  ProviderSearchResponse,
  SearchInput,
  SearchProvider,
  SearchStrategy,
  SearchWarning,
} from "../types.js";
import { requestJson } from "./http.js";
import { PLUGIN_VERSION } from "../version.js";

const KEENABLE_SEARCH_URL = "https://api.keenable.ai/v1/search";
const KEENABLE_PUBLIC_SEARCH_URL = "https://api.keenable.ai/v1/search/public";

const MODE_BY_STRATEGY: Record<SearchStrategy, string> = {
  fast: "realtime",
  balanced: "pro",
  deep: "pro",
};

const SNIPPET_LIMIT_BY_STRATEGY: Record<SearchStrategy, number> = {
  fast: 280,
  balanced: 480,
  deep: 800,
};

interface KeenableResult {
  title?: unknown;
  url?: unknown;
  snippet?: unknown;
  published_at?: unknown;
  acquired_at?: unknown;
}

interface KeenableResponse {
  query?: unknown;
  mode?: unknown;
  results?: unknown;
  warning?: unknown;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function withSiteOperators(query: string, domains: string[] | undefined): {
  query: string;
  site?: string;
} {
  const sites = (domains ?? []).map((domain) => domain.trim()).filter(Boolean);
  if (sites.length === 0) return { query };
  if (sites.length === 1) return { query, site: sites[0] };

  const operators = sites.map((domain) => `site:${domain}`).join(" OR ");
  return { query: `${query} ${operators}` };
}

export function buildKeenableRequest(
  input: SearchInput,
  maxResults: number,
  strategy: SearchStrategy
): Record<string, unknown> {
  const siteQuery = withSiteOperators(input.query, input.include_domains);
  const request: Record<string, unknown> = {
    query: siteQuery.query,
    mode: MODE_BY_STRATEGY[strategy],
    max_results: maxResults,
    snippet_max_length: SNIPPET_LIMIT_BY_STRATEGY[strategy],
  };

  if (siteQuery.site) request.site = siteQuery.site;
  if (input.exclude_domains?.length) request.exclude_domains = input.exclude_domains;
  if (input.published_after) request.published_after = input.published_after;
  if (input.published_before) request.published_before = input.published_before;
  if (input.objective?.trim()) request.objective = input.objective.trim();

  return request;
}

export class KeenableProvider implements SearchProvider {
  readonly id = "keenable" as const;
  readonly label = "Keenable";

  status(): ChannelStatus {
    const key = readApiKey("keenable");
    return {
      id: this.id,
      label: this.label,
      available: true,
      configured: Boolean(key),
      auth_mode: key ? "api_key" : "public",
      strategies: MODE_BY_STRATEGY,
      limitations: [
        ...(key
          ? []
          : ["Running on Keenable's keyless public endpoint, which has shared per-IP rate limits."]),
        "Keenable has no native deep mode; the deep strategy maps to pro.",
      ],
    };
  }

  async search(
    input: SearchInput,
    context: { maxResults: number; strategy: SearchStrategy }
  ): Promise<ProviderSearchResponse> {
    const apiKey = readApiKey("keenable");
    const warnings: SearchWarning[] = [];

    if (context.strategy === "deep") {
      warnings.push({
        code: "deep_mapped_to_pro",
        channel: this.id,
        message: "Keenable has no native deep mode, so this request used pro mode.",
      });
    }

    const data = await requestJson<KeenableResponse>({
      url: apiKey ? KEENABLE_SEARCH_URL : KEENABLE_PUBLIC_SEARCH_URL,
      method: "POST",
      headers: {
        "User-Agent": `codex-search-channels/${PLUGIN_VERSION}`,
        ...(apiKey
          ? { "X-API-Key": apiKey }
          : { "X-Keenable-Title": KEENABLE_TITLE }),
      },
      body: buildKeenableRequest(input, context.maxResults, context.strategy),
      timeoutMs: timeoutForStrategy(context.strategy),
    });

    if (!Array.isArray(data.results)) {
      throw new ProviderError("Keenable returned an unexpected response without a results array.", {
        code: "invalid_response",
        retryable: false,
      });
    }

    const responseWarning = asString(data.warning);
    if (responseWarning) {
      warnings.push({
        code: "provider_warning",
        channel: this.id,
        message: responseWarning,
      });
    }

    const results: ProviderSearchItem[] = [];
    for (const value of data.results) {
      if (!value || typeof value !== "object") continue;
      const item = value as KeenableResult;
      const title = asString(item.title);
      const url = asString(item.url);
      if (!title || !url) continue;

      results.push({
        title,
        url,
        snippet: asString(item.snippet) ?? "",
        ...(asString(item.published_at) ? { published_at: asString(item.published_at) } : {}),
      });
    }

    return {
      channel: this.id,
      applied_mode: asString(data.mode) ?? MODE_BY_STRATEGY[context.strategy],
      results,
      warnings,
    };
  }
}
