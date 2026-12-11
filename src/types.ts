export const CHANNEL_IDS = ["exa", "keenable"] as const;
export type ChannelId = (typeof CHANNEL_IDS)[number];

export const SEARCH_STRATEGIES = ["fast", "balanced", "deep"] as const;
export type SearchStrategy = (typeof SEARCH_STRATEGIES)[number];

export const CHANNEL_MODES = ["strict", "preferred"] as const;
export type ChannelMode = (typeof CHANNEL_MODES)[number];

export const DEFAULT_CHANNELS: readonly ChannelId[] = ["exa", "keenable"];
export const DEFAULT_STRATEGY: SearchStrategy = "balanced";
export const DEFAULT_CHANNEL_MODE: ChannelMode = "strict";
export const DEFAULT_MAX_RESULTS = 8;
export const MAX_RESULTS = 20;

export interface SearchInput {
  query: string;
  channels?: ChannelId[];
  channel_mode?: ChannelMode;
  strategy?: SearchStrategy;
  max_results?: number;
  include_domains?: string[];
  exclude_domains?: string[];
  published_after?: string;
  published_before?: string;
  objective?: string;
}

export interface SearchWarning {
  code: string;
  message: string;
  channel?: ChannelId;
}

export interface SearchErrorInfo {
  channel: ChannelId;
  code: string;
  message: string;
  retryable: boolean;
  status?: number;
  retry_after_seconds?: number;
}

export interface ChannelStatus {
  id: ChannelId;
  label: string;
  available: boolean;
  configured: boolean;
  auth_mode: "api_key" | "public";
  strategies: Record<SearchStrategy, string>;
  limitations: string[];
}

export interface ProviderSearchItem {
  title: string;
  url: string;
  snippet: string;
  published_at?: string;
  author?: string;
}

export interface ProviderSearchResponse {
  channel: ChannelId;
  applied_mode: string;
  results: ProviderSearchItem[];
  warnings: SearchWarning[];
}

export interface UnifiedSearchResult extends ProviderSearchItem {
  channel: ChannelId;
  channels: ChannelId[];
  rank: number;
  provider_rank: number;
}

export interface SearchResponse {
  query: string;
  request: {
    channels_requested: ChannelId[];
    channel_mode: ChannelMode;
    strategy: SearchStrategy;
    max_results: number;
    include_domains: string[];
    exclude_domains: string[];
    published_after?: string;
    published_before?: string;
  };
  channels_attempted: ChannelId[];
  channels_used: ChannelId[];
  strategy_applied: Partial<Record<ChannelId, string>>;
  results: UnifiedSearchResult[];
  errors: SearchErrorInfo[];
  warnings: SearchWarning[];
  elapsed_ms: number;
}

export interface SearchProvider {
  id: ChannelId;
  label: string;
  status(): ChannelStatus;
  search(
    input: SearchInput,
    context: {
      maxResults: number;
      strategy: SearchStrategy;
    }
  ): Promise<ProviderSearchResponse>;
}
