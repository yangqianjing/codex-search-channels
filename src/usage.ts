import { ProviderError } from "./errors.js";
import { readApiKey } from "./config.js";
import { requestJson } from "./providers/http.js";
import type { ChannelId } from "./types.js";

export type UsageStatus =
  | "ok"
  | "partial"
  | "not_configured"
  | "permission_required"
  | "unsupported"
  | "error";

export interface UsageBalance {
  amount: number;
  amount_text: string;
  currency: string;
}

export interface UsageDay {
  date: string;
  search: number;
  fetch: number;
  select: number;
  extract: number;
  requests: number;
  credits: number;
  cost_usd: number;
}

export interface UsageWindow {
  period_days: number;
  requests?: number;
  credits?: number;
  cost_usd?: number;
  timezone: "UTC";
  today?: UsageDay;
  daily?: UsageDay[];
}

export interface ChannelUsage {
  id: ChannelId;
  label: string;
  configured: boolean;
  status: UsageStatus;
  balance?: UsageBalance;
  usage?: UsageWindow;
  source_url: string;
  note?: string;
  error?: {
    code: string;
    message: string;
    status?: number;
  };
}

export interface UsageSnapshot {
  generated_at: string;
  period_days: number;
  channels: ChannelUsage[];
}

export const USAGE_PERIOD_DAYS = 30;
export const EXA_CREDITS_URL = "https://admin-api.exa.ai/team-management/credits";
export const KEENABLE_BILLING_URL = "https://api.keenable.ai/v1/billing";
export const KEENABLE_USAGE_URL = "https://api.keenable.ai/v1/usage?days=30";

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function asNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function money(value: unknown): UsageBalance | undefined {
  const record = asRecord(value);
  const amount = asNumber(record?.amount ?? record?.amount_decimal ?? record?.amountDecimal);
  if (amount === undefined) return undefined;
  const amountText =
    asString(record?.amount_decimal) ??
    asString(record?.amountDecimal) ??
    String(amount);
  return {
    amount,
    amount_text: amountText,
    currency: (asString(record?.currency) ?? "usd").toLowerCase(),
  };
}

function errorFor(channel: ChannelId, error: unknown, sourceUrl: string, configured: boolean): ChannelUsage {
  const providerError = error instanceof ProviderError ? error : undefined;
  const status =
    providerError?.status === 401 || providerError?.status === 403
      ? "permission_required"
      : providerError?.status === 404
        ? "unsupported"
        : "error";
  return {
    id: channel,
    label: channel === "exa" ? "Exa" : "Keenable",
    configured,
    status,
    source_url: sourceUrl,
    error: {
      code: providerError?.code ?? "usage_unavailable",
      message:
        error instanceof Error && error.message.trim()
          ? error.message.trim().slice(0, 500)
          : "Usage data could not be loaded.",
      ...(providerError?.status !== undefined ? { status: providerError.status } : {}),
    },
  };
}

async function loadExaUsage(): Promise<ChannelUsage> {
  const searchKey = readApiKey("exa");
  const serviceKey = process.env.EXA_SERVICE_KEY?.trim() || searchKey;

  if (!serviceKey) {
    return {
      id: "exa",
      label: "Exa",
      configured: false,
      status: "not_configured",
      source_url: EXA_CREDITS_URL,
      note: "Set EXA_API_KEY for search and EXA_SERVICE_KEY for Exa Team Management usage.",
    };
  }

  try {
    const data = await requestJson<Record<string, unknown>>({
      url: EXA_CREDITS_URL,
      method: "GET",
      headers: { "x-api-key": serviceKey },
      timeoutMs: 12_000,
    });
    const credits = asNumber(data.credits_usd);
    if (credits === undefined) {
      return {
        id: "exa",
        label: "Exa",
        configured: true,
        status: "unsupported",
        source_url: EXA_CREDITS_URL,
        note: "Exa returned no team credit balance for this key.",
      };
    }
    return {
      id: "exa",
      label: "Exa",
      configured: true,
      status: "ok",
      balance: { amount: credits, amount_text: String(credits), currency: "usd" },
      source_url: EXA_CREDITS_URL,
      ...(process.env.EXA_SERVICE_KEY?.trim()
        ? {}
        : { note: "Using EXA_API_KEY; Exa Team Management may require EXA_SERVICE_KEY." }),
    };
  } catch (error) {
    return errorFor("exa", error, EXA_CREDITS_URL, true);
  }
}

const USAGE_ACTIONS = ["search", "fetch", "select", "extract"] as const;

function emptyUsageDay(date: string): UsageDay {
  return {
    date,
    search: 0,
    fetch: 0,
    select: 0,
    extract: 0,
    requests: 0,
    credits: 0,
    cost_usd: 0,
  };
}

function aggregateDailyUsage(keys: unknown[]): UsageDay[] {
  const byDate = new Map<string, UsageDay>();
  for (const value of keys) {
    const key = asRecord(value);
    if (!key || !Array.isArray(key.daily)) continue;
    for (const rawDay of key.daily) {
      const day = asRecord(rawDay);
      const date = asString(day?.date);
      if (!day || !date) continue;
      const aggregate = byDate.get(date) ?? emptyUsageDay(date);
      for (const action of USAGE_ACTIONS) {
        aggregate[action] += asNumber(day[action]) ?? 0;
      }
      const creditsRecord = asRecord(day.credits);
      const creditsValue = asNumber(day.credits);
      if (creditsValue !== undefined) {
        aggregate.credits += creditsValue;
      } else if (creditsRecord) {
        for (const action of USAGE_ACTIONS) {
          aggregate.credits += asNumber(creditsRecord[action]) ?? 0;
        }
      }
      byDate.set(date, aggregate);
    }
  }

  return [...byDate.values()]
    .map((day) => ({
      ...day,
      requests: USAGE_ACTIONS.reduce((total, action) => total + day[action], 0),
      cost_usd: day.credits * 0.004,
    }))
    .sort((left, right) => left.date.localeCompare(right.date));
}

function dailyUsageForDate(daily: UsageDay[], date: string): UsageDay {
  return daily.find((day) => day.date === date) ?? emptyUsageDay(date);
}
async function loadKeenableUsage(): Promise<ChannelUsage> {
  const apiKey = readApiKey("keenable");
  if (!apiKey) {
    return {
      id: "keenable",
      label: "Keenable",
      configured: false,
      status: "not_configured",
      source_url: KEENABLE_BILLING_URL,
      note: "Set KEENABLE_API_KEY to load organization balance and usage.",
    };
  }

  const headers = { "X-API-Key": apiKey };
  const [billingResult, usageResult] = await Promise.allSettled([
    requestJson<Record<string, unknown>>({
      url: KEENABLE_BILLING_URL,
      method: "GET",
      headers,
      timeoutMs: 12_000,
    }),
    requestJson<Record<string, unknown>>({
      url: KEENABLE_USAGE_URL,
      method: "GET",
      headers,
      timeoutMs: 12_000,
    }),
  ]);

  const billing = billingResult.status === "fulfilled" ? billingResult.value : undefined;
  const usage = usageResult.status === "fulfilled" ? usageResult.value : undefined;
  const account = asRecord(billing?.account);
  const balance = money(account?.balance && asRecord(account.balance)?.available);
  const keys = Array.isArray(usage?.keys) ? usage.keys : [];
  let requests: number | undefined;
  let credits: number | undefined;
  for (const value of keys) {
    const record = asRecord(value);
    const nextRequests = asNumber(record?.total);
    const nextCredits = asNumber(record?.credits_total);
    if (nextRequests !== undefined) requests = (requests ?? 0) + nextRequests;
    if (nextCredits !== undefined) credits = (credits ?? 0) + nextCredits;
  }
  const daily = aggregateDailyUsage(keys);
  const todayDate = new Date().toISOString().slice(0, 10);
  const today = dailyUsageForDate(daily, todayDate);

  if (!billing && !usage) {
    return errorFor(
      "keenable",
      billingResult.status === "rejected" ? billingResult.reason : usageResult.status === "rejected" ? usageResult.reason : new Error("Usage data could not be loaded."),
      KEENABLE_BILLING_URL,
      true
    );
  }

  const notes: string[] = [];
  if (!billing) notes.push("Keenable balance could not be loaded.");
  if (!usage) notes.push("Keenable usage history could not be loaded.");
  if (usage) notes.push("Usage totals use UTC daily buckets and cover the whole Keenable organization, not only this key.");

  return {
    id: "keenable",
    label: "Keenable",
    configured: true,
    status: billing && usage ? "ok" : "partial",
    ...(balance ? { balance } : {}),
    ...(usage
      ? {
          usage: {
            period_days: USAGE_PERIOD_DAYS,
            ...(requests !== undefined ? { requests } : {}),
            ...(credits !== undefined ? { credits } : {}),
            ...(credits !== undefined ? { cost_usd: credits * 0.004 } : {}),
            timezone: "UTC",
            today,
            daily,
          },
        }
      : {}),
    source_url: KEENABLE_BILLING_URL,
    ...(notes.length > 0 ? { note: notes.join(" ") } : {}),
  };
}

export async function getChannelUsage(): Promise<UsageSnapshot> {
  const channels = await Promise.all([loadExaUsage(), loadKeenableUsage()]);
  return {
    generated_at: new Date().toISOString(),
    period_days: USAGE_PERIOD_DAYS,
    channels,
  };
}

export function formatUsageText(snapshot: UsageSnapshot): string {
  const lines = [`Usage snapshot (${snapshot.period_days} days):`];
  for (const channel of snapshot.channels) {
    const balance = channel.balance
      ? ` balance ${channel.balance.currency.toUpperCase()} ${channel.balance.amount_text}`
      : " balance unavailable";
    const usage = channel.usage
      ? `, usage ${channel.usage.requests ?? "?"} requests / ${channel.usage.credits ?? "?"} credits${channel.usage.today ? `; today ${channel.usage.today.search} searches / $${channel.usage.today.cost_usd.toFixed(3)}` : ""}`
      : "";
    lines.push(`- ${channel.label}: ${channel.status}${balance}${usage}`);
    if (channel.note) lines.push(`  ${channel.note}`);
    if (channel.error) lines.push(`  ${channel.error.code}: ${channel.error.message}`);
  }
  return lines.join("\n");
}