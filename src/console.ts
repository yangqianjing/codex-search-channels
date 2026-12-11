import { createSearchProviders } from "./search.js";
import {
  DEFAULT_CHANNELS,
  DEFAULT_CHANNEL_MODE,
  DEFAULT_MAX_RESULTS,
  DEFAULT_STRATEGY,
  type ChannelId,
  type ChannelMode,
  type ChannelStatus,
  type SearchProvider,
  type SearchStrategy,
} from "./types.js";
import { PLUGIN_VERSION } from "./version.js";

export const SEARCH_CONSOLE_URI = "ui://search-channels/console-v1.html";
export const SEARCH_CONSOLE_MIME_TYPE = "text/html;profile=mcp-app";

export const STRATEGY_DESCRIPTIONS: Record<SearchStrategy, string> = {
  fast: "Latency-sensitive lookup, such as current facts or quick documentation checks.",
  balanced: "Default quality/latency tradeoff for normal web search.",
  deep: "Broader or more expensive research. Native depth varies by provider.",
};

export const SEARCH_GUIDANCE = [
  "Exa requires EXA_API_KEY. Keenable works without a key through its shared public endpoint.",
  "An explicit user channel choice must be passed to search_web with channel_mode=strict.",
  "Use channel_mode=preferred only when the user permits another channel as a fallback.",
  "API keys must be configured in the environment before Codex starts and must never be pasted into chat.",
];

export interface ConsoleState {
  version: string;
  generated_at: string;
  defaults: {
    channels: ChannelId[];
    channel_mode: ChannelMode;
    strategy: SearchStrategy;
    max_results: number;
  };
  channels: ChannelStatus[];
  strategies: Record<SearchStrategy, string>;
  guidance: string[];
}

export function createConsoleState(
  providers: SearchProvider[] = createSearchProviders()
): ConsoleState {
  return {
    version: PLUGIN_VERSION,
    generated_at: new Date().toISOString(),
    defaults: {
      channels: [...DEFAULT_CHANNELS],
      channel_mode: DEFAULT_CHANNEL_MODE,
      strategy: DEFAULT_STRATEGY,
      max_results: DEFAULT_MAX_RESULTS,
    },
    channels: providers.map((provider) => provider.status()),
    strategies: { ...STRATEGY_DESCRIPTIONS },
    guidance: [...SEARCH_GUIDANCE],
  };
}
