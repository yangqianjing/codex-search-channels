export const CHANNEL_ORDER = ["exa", "keenable"];

export function normalizeChannel(raw) {
  if (!raw || typeof raw !== "object" || !CHANNEL_ORDER.includes(raw.id)) return null;
  const strategies = raw.strategies && typeof raw.strategies === "object" ? raw.strategies : {};
  return {
    id: raw.id,
    label: typeof raw.label === "string" && raw.label.trim() ? raw.label.trim() : raw.id === "exa" ? "Exa" : "Keenable",
    available: typeof raw.available === "boolean" ? raw.available : null,
    configured: typeof raw.configured === "boolean" ? raw.configured : null,
    auth_mode: raw.auth_mode === "public" ? "public" : "api_key",
    strategies: {
      fast: typeof strategies.fast === "string" && strategies.fast.trim() ? strategies.fast.trim() : "—",
      balanced: typeof strategies.balanced === "string" && strategies.balanced.trim() ? strategies.balanced.trim() : "—",
      deep: typeof strategies.deep === "string" && strategies.deep.trim() ? strategies.deep.trim() : "—"
    },
    limitations: Array.isArray(raw.limitations)
      ? raw.limitations.map((item) => String(item)).filter(Boolean)
      : raw.limitations ? [String(raw.limitations)] : []
  };
}

function normalizeUsageDay(raw) {
  if (!raw || typeof raw.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw.date) || !Number.isFinite(Date.parse(raw.date))) return null;
  const number = (value) => Number.isFinite(Number(value)) ? Number(value) : 0;
  return {
    date: raw.date,
    search: number(raw.search),
    fetch: number(raw.fetch),
    select: number(raw.select),
    extract: number(raw.extract),
    requests: number(raw.requests),
    credits: number(raw.credits),
    cost_usd: number(raw.cost_usd)
  };
}

export function normalizeUsage(raw) {
  if (!raw || typeof raw !== "object" || !CHANNEL_ORDER.includes(raw.id)) return null;
  const balance = raw.balance && typeof raw.balance === "object" && raw.balance.amount != null
    ? {
        amount: Number(raw.balance.amount),
        amount_text: typeof raw.balance.amount_text === "string" ? raw.balance.amount_text : String(raw.balance.amount ?? ""),
        currency: typeof raw.balance.currency === "string" ? raw.balance.currency.toLowerCase() : "usd"
      }
    : null;
  const usage = raw.usage && typeof raw.usage === "object"
    ? {
        period_days: Number(raw.usage.period_days) || 30,
        requests: Number.isFinite(Number(raw.usage.requests)) ? Number(raw.usage.requests) : undefined,
        credits: Number.isFinite(Number(raw.usage.credits)) ? Number(raw.usage.credits) : undefined,
        cost_usd: Number.isFinite(Number(raw.usage.cost_usd)) ? Number(raw.usage.cost_usd) : undefined,
        timezone: "UTC",
        today: normalizeUsageDay(raw.usage.today),
        daily: Array.isArray(raw.usage.daily)
          ? raw.usage.daily.map(normalizeUsageDay).filter(Boolean)
          : []
      }
    : null;
  return {
    id: raw.id,
    label: typeof raw.label === "string" && raw.label.trim() ? raw.label.trim() : raw.id,
    configured: raw.configured === true,
    status: ["ok", "partial", "not_configured", "permission_required", "unsupported", "error"].includes(raw.status) ? raw.status : "error",
    balance: balance && Number.isFinite(balance.amount) ? balance : null,
    usage,
    note: typeof raw.note === "string" ? raw.note : "",
    error: raw.error && typeof raw.error === "object"
      ? { code: String(raw.error.code || "usage_unavailable"), message: String(raw.error.message || "Usage data could not be loaded.") }
      : null
  };
}

export function safeHttpUrl(value) {
  try {
    const url = new URL(String(value || ""));
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.href;
  } catch {
    return null;
  }
}

export const defaults = { channels: CHANNEL_ORDER, channel_mode: "strict", strategy: "balanced", max_results: 8 };

export function catalogDefaults(data, previous = defaults) {
  const next = data.defaults || {};
  const channels = next.channels ?? data.default_channels;
  const known = CHANNEL_ORDER.filter(id => Array.isArray(channels) && channels.includes(id));
  return {
    channels: known.length ? known : previous.channels,
    channel_mode: ["preferred", "strict"].includes(next.channel_mode) ? next.channel_mode : previous.channel_mode,
    strategy: ["fast", "balanced", "deep"].includes(next.strategy) ? next.strategy : previous.strategy,
    max_results: Number.isInteger(next.max_results) ? Math.max(1, Math.min(20, next.max_results)) : previous.max_results
  };
}

export function readConfig(fields) {
  const input = {
    query: fields.get("query").trim(),
    channels: fields.getAll("channels"),
    channel_mode: fields.get("channel_mode"),
    strategy: fields.get("strategy"),
    max_results: Number(fields.get("max_results"))
  };
  for (const name of ["include_domains", "exclude_domains"]) {
    const domains = [...new Set(fields.get(name).split(/[\s,;，；]+/u).filter(Boolean))];
    if (domains.length) input[name] = domains;
  }
  for (const name of ["published_after", "published_before", "objective"]) {
    const value = fields.get(name).trim();
    if (value) input[name] = value;
  }
  return input;
}

export function validate(config) {
  if (!config.query) return ["query", "Enter a search query."];
  if (!config.channels.length) return ["channels", "Select at least one channel."];
  for (const key of ["include_domains", "exclude_domains"]) {
    if (config[key]?.length > 20) return [key, "Enter up to 20 domains per field."];
  }
  if (config.published_after && config.published_before && config.published_after > config.published_before) {
    return ["published_before", "The end date cannot be earlier than the start date."];
  }
  return null;
}

export function resultChannels(result) {
  const ids = result.channels?.length ? result.channels : [result.channel];
  return CHANNEL_ORDER.filter(id => ids.includes(id));
}

export function filterResults(results, source) {
  if (source === "all") return results;
  return results.filter(result => {
    const channels = resultChannels(result);
    return source === "both" ? channels.length > 1 : channels.includes(source);
  });
}

export function localTotals(daily, id) {
  if (!daily?.length) return {};
  const calls = daily.reduce((sum, day) => sum + day[id].calls, 0);
  const successes = daily.reduce((sum, day) => sum + day[id].successes, 0);
  return { calls, today: daily.at(-1)[id].calls, rate: calls ? successes / calls : undefined };
}

export function chartData(daily, usage, scope, period) {
  if (scope === "org") {
    const available = usage?.daily || [];
    const today = usage?.today;
    const end = today?.date ?? available.at(-1)?.date;
    if (!end || !available.length) return [];
    const start = new Date(Date.parse(end) - (period - 1) * 86_400_000).toISOString().slice(0, 10);
    return available.filter(day => day.date >= start && day.date <= end)
      .map(day => ({ date: day.date, values: [day.requests] }));
  }
  return (daily || []).slice(-period).map(day => ({ date: day.date, values: CHANNEL_ORDER.map(id => day[id].calls) }));
}
