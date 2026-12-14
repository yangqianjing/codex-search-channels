import { translate as t } from "./i18n.js";
import { CHANNEL_ORDER } from "./model.js";
import { action, byId, channelName, el, emptyState, formatTime, icon, modeLabel, resultCount } from "./view.js";

const spend = amount => Number.isFinite(amount) ? `$${amount.toFixed(3)}` : "—";

function usageMetrics(title, usage, className) {
  const block = el("div", className);
  const values = el("div", "metrics");
  const stats = [["Requests", usage.requests], ["Credits", usage.credits], ["Spend", spend(usage.cost_usd)]];
  if (usage.search != null) stats.unshift(["Queries", usage.search]);
  for (const [label, value] of stats) {
    const metric = el("div", "metric");
    metric.append(el("span", "metric-label", t(label)), el("strong", "", value ?? "—"));
    values.append(metric);
  }
  block.append(el("h4", "metric-heading", title), values);
  return block;
}

function usageTable(usage) {
  const table = el("table", "usage-table");
  const title = `${t("Last 7 days")} · UTC`;
  const caption = table.createCaption();
  caption.className = "metric-heading";
  caption.textContent = title;
  const header = table.createTHead().insertRow();
  for (const label of ["Date", "", "Queries", "Requests", "Credits", "Spend"]) header.append(el("th", "", t(label)));
  const body = table.createTBody();
  const days = usage.daily.slice(-7).reverse();
  const max = Math.max(1, ...days.map(day => day.search));
  for (const day of days) {
    const row = body.insertRow();
    if (day.date === usage.today?.date) row.className = "current";
    const date = row.insertCell();
    date.textContent = day.date.slice(5);
    date.title = day.date;
    const meter = el("span", "meter");
    const bar = el("span");
    bar.style.width = `${100 * day.search / max}%`;
    meter.append(bar);
    row.insertCell().append(meter);
    for (const value of [day.search, day.requests, day.credits, spend(day.cost_usd)]) row.insertCell().textContent = value;
  }
  return table;
}

function appendUsage(node, data) {
  const { usage, status, balance } = data;
  if (balance) {
    const line = el("div", "usage-line");
    line.append(el("strong", "", `${balance.currency.toUpperCase()} ${balance.amount_text}`), el("span", "", t("Balance")));
    node.append(line);
  }
  if (usage) {
    node.append(usageMetrics(t("{days}-day totals", { days: usage.period_days }), usage, "usage-total"));
    if (usage.today) node.append(usageMetrics(`${t("Today")} · ${usage.today.date} UTC`, usage.today, "usage-today"));
    if (usage.daily.length) node.append(usageTable(usage));
  }
  const labels = {
    partial: "Some usage data is unavailable.",
    not_configured: "Usage requires a key",
    permission_required: data.id === "exa" ? "Team credits require EXA_SERVICE_KEY. This does not affect search access." : "Permission required",
    unsupported: "Balance unavailable",
    error: "Usage unavailable"
  };
  if (Object.hasOwn(labels, status) && !data.note) node.append(el("p", "usage-note", t(labels[status])));
  if (data.note) node.append(el("p", "usage-note", data.note.split(/(?<=\.) (?=[A-Z])/).map(part => t(part)).join(" ")));
  if (data.error && status !== "permission_required") node.append(el("p", "usage-note", t(data.error.message)));
}

function channelCard(channel, usage) {
  const node = el("article", "channel-card");
  node.dataset.channel = channel.id;
  const heading = el("div", "channel-title");
  const name = el("h3", "", channel.label);
  name.prepend(icon(channel.id, "mark"));
  const available = channel.available;
  const state = el("span", "channel-state", t(available == null ? "Waiting for Codex" : available ? "Available" : "Unavailable"));
  if (available != null) {
    state.dataset.tone = available ? "good" : "warn";
    state.prepend(icon(available ? "check" : "alert"));
  }
  heading.append(name, state);
  const auth = channel.configured == null ? "Authentication unknown" : channel.auth_mode === "public" ? "Shared public access" : channel.configured ? "API key configured" : "API key missing";
  node.append(heading, el("p", "channel-auth", t(auth)));
  if (usage) appendUsage(node, usage);
  const details = el("details", "channel-details");
  details.append(el("summary", "", t("Modes & limits")));
  for (const [name, value] of Object.entries(channel.strategies)) {
    const line = el("p", "", `${modeLabel(name)} → `);
    line.append(el("code", "", value));
    details.append(line);
  }
  for (const message of channel.limitations) details.append(el("p", "", t(message)));
  node.append(details);
  return node;
}

export function renderChannels(state) {
  const connected = state.connection === "Connected";
  const loading = Boolean(state.refreshing || state.usageLoading);
  byId("refresh-button").disabled = !connected || loading;
  byId("refresh-button").setAttribute("aria-busy", String(loading));
  const latest = state.usageAt || state.statusAt;
  byId("snapshot-time").textContent = loading ? t("Loading…") : latest ? t("Updated {time}", { time: `${formatTime(latest, true)} UTC` }) : t("Waiting for Codex");
  const note = byId("usage-feedback");
  note.textContent = [state.catalogError, state.usageError].filter(Boolean).map(error => t(error)).join(" ");
  note.hidden = !note.textContent;
  const list = byId("channel-grid");
  const open = new Set([...list.querySelectorAll("details[open]")].map(details => details.parentElement.dataset.channel));
  list.replaceChildren();
  for (const id of CHANNEL_ORDER) {
    const card = channelCard(state.channels.get(id), state.usage.get(id));
    card.querySelector("details").open = open.has(id);
    list.append(card);
  }
}

export function renderStrategy(state) {
  const list = byId("guidance-list");
  list.replaceChildren(...state.guidance.map(item => el("li", "", t(item))));
  byId("guidance-panel").hidden = !list.childElementCount;
  const doc = state.strategyDoc;
  byId("strategy-source").textContent = doc?.source || "skills/search-router/SKILL.md";
  byId("strategy-updated").textContent = doc?.loaded_at ? t("Updated {time}", { time: formatTime(doc.loaded_at) }) : "";
  byId("strategy-content").textContent = doc?.content ?? t(state.strategyLoading ? "Loading…" : state.strategyError || "Waiting for Codex");
  byId("retry-strategy").hidden = !state.strategyError;
}

export function renderHistory(state, restore) {
  const list = byId("history-list");
  list.replaceChildren();
  byId("clear-history").disabled = state.history.length === 0;
  if (!state.history.length) list.append(emptyState("No recent searches", "Your queries stay here until you close the console."));
  for (const { config, count, time } of state.history) {
    const item = el("article", "history-item");
    const title = el("div");
    title.append(el("h3", "history-query", config.query), el("time", "", formatTime(time)));
    const meta = [config.channels.map(channelName).join(" + "), modeLabel(config.strategy), modeLabel(config.channel_mode)];
    if (count != null) meta.push(resultCount(count));
    const actions = el("footer", "history-actions");
    const run = action("Run again", "secondary", () => restore(config, true));
    const load = action("Restore", "plain", () => restore(config, false));
    run.disabled = load.disabled = Boolean(state.view?.pending);
    actions.append(run, load);
    item.append(title, el("p", "history-meta", meta.join(" · ")), actions);
    list.append(item);
  }
}
