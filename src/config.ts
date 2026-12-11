import type { ChannelId, SearchStrategy } from "./types.js";

const ENV_KEYS = {
  exa: "EXA_API_KEY",
  keenable: "KEENABLE_API_KEY",
} as const;

export function readApiKey(channel: ChannelId): string | undefined {
  const value = process.env[ENV_KEYS[channel]]?.trim();
  return value ? value : undefined;
}

export function describeMissingKey(channel: ChannelId): string {
  return `${ENV_KEYS[channel]} is not configured in the environment available to Codex.`;
}

export function timeoutForStrategy(strategy: SearchStrategy): number {
  switch (strategy) {
    case "fast":
      return 20_000;
    case "balanced":
      return 35_000;
    case "deep":
      return 90_000;
  }
}

export const KEENABLE_TITLE = "codex-search-channels";
