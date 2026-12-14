import { z } from "zod";
import {
  CHANNEL_IDS,
  CHANNEL_MODES,
  MAX_RESULTS,
  SEARCH_STRATEGIES,
} from "./types.js";

const channel = z.enum(CHANNEL_IDS);
const strategy = z.enum(SEARCH_STRATEGIES);

export const searchInputShape = {
  query: z
    .string()
    .trim()
    .min(1)
    .max(4_000)
    .describe("The search query. Prefer a natural-language description of the pages or facts needed."),
  channels: z
    .array(channel)
    .min(1)
    .max(CHANNEL_IDS.length)
    .optional()
    .describe(
      "Exact provider channel ids. Pass [\"exa\"] or [\"keenable\"] when the user names one. Pass both for deliberate cross-channel search. Omit to query both Exa and Keenable by default."
    ),
  channel_mode: z
    .enum(CHANNEL_MODES)
    .optional()
    .describe(
      "Use strict when the user requires specific channels. Use preferred only when the user says to prefer a channel but allows alternatives."
    ),
  strategy: strategy
    .optional()
    .describe(
      "fast for latency-sensitive lookups; balanced for normal search; deep for broad or consequential research."
    ),
  max_results: z
    .number()
    .int()
    .min(1)
    .max(MAX_RESULTS)
    .optional()
    .describe("Maximum number of merged, deduplicated results to return."),
  include_domains: z
    .array(z.string().trim().min(1))
    .max(20)
    .optional()
    .describe("Only return results from these domains or domain paths."),
  exclude_domains: z
    .array(z.string().trim().min(1))
    .max(20)
    .optional()
    .describe("Exclude these domains from results."),
  published_after: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .optional()
    .describe("Lower publication-date bound, preferably YYYY-MM-DD or ISO 8601."),
  published_before: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .optional()
    .describe("Upper publication-date bound, preferably YYYY-MM-DD or ISO 8601."),
  objective: z
    .string()
    .trim()
    .max(1_000)
    .optional()
    .describe(
      "A short, non-sensitive description of what a useful result must establish. Do not include conversation content or personal data."
    ),
} as const;

const warningSchema = z.object({
  code: z.string(),
  message: z.string(),
  channel: channel.optional(),
});

const errorSchema = z.object({
  channel,
  code: z.string(),
  message: z.string(),
  retryable: z.boolean(),
  status: z.number().optional(),
  retry_after_seconds: z.number().optional(),
});

const resultSchema = z.object({
  title: z.string(),
  url: z.string(),
  snippet: z.string(),
  published_at: z.string().optional(),
  author: z.string().optional(),
  channel,
  channels: z.array(channel),
  rank: z.number(),
  provider_rank: z.number(),
});

export const searchOutputShape = {
  query: z.string(),
  request: z.object({
    channels_requested: z.array(channel),
    channel_mode: z.enum(CHANNEL_MODES),
    strategy,
    max_results: z.number(),
    include_domains: z.array(z.string()),
    exclude_domains: z.array(z.string()),
    published_after: z.string().optional(),
    published_before: z.string().optional(),
  }),
  channels_attempted: z.array(channel),
  channels_used: z.array(channel),
  strategy_applied: z.record(z.string(), z.string()),
  results: z.array(resultSchema),
  errors: z.array(errorSchema),
  warnings: z.array(warningSchema),
  elapsed_ms: z.number(),
} as const;

export const channelStatusSchema = z.object({
  id: channel,
  label: z.string(),
  available: z.boolean(),
  configured: z.boolean(),
  auth_mode: z.enum(["api_key", "public"]),
  strategies: z.object({
    fast: z.string(),
    balanced: z.string(),
    deep: z.string(),
  }),
  limitations: z.array(z.string()),
});

export const listChannelsOutputShape = {
  default_channels: z.array(channel),
  channels: z.array(channelStatusSchema),
  strategies: z.object({
    fast: z.string(),
    balanced: z.string(),
    deep: z.string(),
  }),
  guidance: z.array(z.string()),
} as const;

export const activityRecordSchema = z.object({
  at: z.iso.datetime(),
  channel,
  strategy,
  success: z.boolean(),
  results: z.number().int().nonnegative(),
  elapsed_ms: z.number().int().nonnegative(),
});

export const activityInputShape = {
  channel: channel.optional().describe("Filter call records by provider."),
  outcome: z.enum(["success", "failure"]).optional(),
  date: z.iso.date().optional().describe("UTC date of the calls (YYYY-MM-DD)."),
  offset: z.number().int().nonnegative().optional(),
  limit: z.number().int().min(1).max(50).optional().describe("Page size, default 10."),
} as const;

const dailyCounts = z.object({ calls: z.number(), successes: z.number() });
export const activityOutputShape = {
  generated_at: z.string(),
  incomplete: z.boolean(),
  daily: z.array(z.object({ date: z.string(), exa: dailyCounts, keenable: dailyCounts })),
  total: z.number(),
  records: z.array(activityRecordSchema),
} as const;

const usageBalanceSchema = z.object({
  amount: z.number(),
  amount_text: z.string(),
  currency: z.string(),
});

const usageDaySchema = z.object({
  date: z.string(),
  search: z.number(),
  fetch: z.number(),
  select: z.number(),
  extract: z.number(),
  requests: z.number(),
  credits: z.number(),
  cost_usd: z.number(),
});

const usageWindowSchema = z.object({
  period_days: z.number(),
  requests: z.number().optional(),
  credits: z.number().optional(),
  cost_usd: z.number().optional(),
  timezone: z.literal("UTC"),
  today: usageDaySchema.optional(),
  daily: z.array(usageDaySchema).optional(),
});

const channelUsageSchema = z.object({
  id: channel,
  label: z.string(),
  configured: z.boolean(),
  status: z.enum(["ok", "partial", "not_configured", "permission_required", "unsupported", "error"]),
  balance: usageBalanceSchema.optional(),
  usage: usageWindowSchema.optional(),
  source_url: z.string(),
  note: z.string().optional(),
  error: z.object({
    code: z.string(),
    message: z.string(),
    status: z.number().optional(),
  }).optional(),
});

export const strategyOutputShape = {
  title: z.string(),
  source: z.string(),
  version: z.string(),
  read_only: z.literal(true),
  content: z.string(),
  loaded_at: z.string(),
} as const;
export const usageOutputShape = {
  generated_at: z.string(),
  period_days: z.number(),
  channels: z.array(channelUsageSchema),
} as const;
export const consoleOutputShape = {
  version: z.string(),
  generated_at: z.string(),
  defaults: z.object({
    channels: z.array(channel),
    channel_mode: z.enum(CHANNEL_MODES),
    strategy,
    max_results: z.number(),
  }),
  channels: z.array(channelStatusSchema),
  strategies: z.object({
    fast: z.string(),
    balanced: z.string(),
    deep: z.string(),
  }),
  guidance: z.array(z.string()),
} as const;
