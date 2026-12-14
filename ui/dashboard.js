import { translate as t } from "./i18n.js";
import { CHANNEL_ORDER, chartData, localTotals } from "./model.js";
import { byId, channelName, el, formatTime, icon, modeLabel } from "./view.js";

export const PAGE_SIZE = 8;
const number = value => Number.isFinite(value) ? value.toLocaleString(document.documentElement.lang) : "—";
const money = (amount, currency = "usd") => Number.isFinite(amount) && /^[a-z]{3}$/i.test(currency)
  ? amount.toLocaleString("en-US", { style: "currency", currency, minimumFractionDigits: 2, maximumFractionDigits: 4 }) : "—";
const stamp = date => date.slice(5, 10).replace("-", "/");
const toggle = (id, on) => byId(id).setAttribute("aria-pressed", String(on));

function overview(state, id) {
  const channel = state.channels.get(id);
  const account = state.usage.get(id);
  const totals = localTotals(state.activity?.daily, id);
  const card = el("article", "provider");
  card.dataset.channel = id;
  const head = el("div", "provider-heading");
  const badge = el("span", "badge");
  badge.append(icon(id));
  const status = channel.available == null ? "Waiting for Codex" : !channel.available ? "Unavailable"
    : channel.auth_mode === "public" ? "Shared public access" : "Available";
  const availability = el("span", "availability", t(status));
  availability.dataset.available = String(channel.available);
  head.append(badge, el("h2", "", channelName(id)), availability);
  const stats = el("dl", "provider-stats");
  const metrics = [
    ["Local calls · 30d", number(totals.calls)], ["Calls today · local", number(totals.today)],
    ["Success · 30 days", totals.rate == null ? "—" : `${+(totals.rate * 100).toFixed(1)}%`],
    [id === "exa" ? "Team balance" : "Org balance", money(account?.balance?.amount, account?.balance?.currency)]
  ];
  for (const [label, value] of metrics) {
    const metric = el("div");
    metric.append(el("dt", "", t(label)), el("dd", "", value));
    stats.append(metric);
  }
  const note = el("div", "account-info");
  const usage = account?.usage;
  if (id === "keenable" && usage) {
    note.append(icon("usage"), el("span", "", t("Org · 30 days")),
      el("strong", "", t("{n} requests", { n: number(usage.requests) })),
      el("span", "", t("{n} credits", { n: number(usage.credits) })),
      el("span", "", t("Est. {cost}", { cost: money(usage.cost_usd) })));
  } else {
    const message = !account ? state.usageLoading ? "Loading…" : "Usage unavailable"
      : id === "exa" && account.balance ? "Exa reports team balance only. Calls are counted locally."
      : id === "exa" && (channel.configured === false || account.status === "not_configured") ? "EXA_API_KEY is not configured in the environment available to Codex."
      : id === "exa" && account.status === "permission_required" ? "Team balance requires EXA_SERVICE_KEY."
      : account.status === "not_configured" ? "Set KEENABLE_API_KEY to load organization balance and usage."
      : account.status === "permission_required" ? "Permission required"
      : id === "exa" ? "Balance unavailable" : "Keenable usage history could not be loaded.";
    note.append(icon("info"), el("span", "", t(message)));
  }
  card.append(head, stats, note);
  return card;
}

function renderTrend(state, org, usage) {
  const { period } = state;
  toggle("local-scope", !org);
  toggle("org-scope", org);
  toggle("week", period === 7);
  toggle("month", period === 30);
  const points = chartData(state.activity?.daily, usage, org ? "org" : "local", period);
  const legend = byId("legend");
  const chart = byId("trend");
  legend.replaceChildren();
  chart.replaceChildren();
  if (!points.length) {
    const loading = org ? state.usageLoading : state.activityLoading;
    chart.append(el("p", "report-empty", t(loading ? "Loading…" : org ? "No organization usage available." : "Local records unavailable.")));
    return;
  }
  const ids = org ? ["keenable"] : CHANNEL_ORDER;
  for (const [index, id] of ids.entries()) {
    const item = el("span", "series", channelName(id));
    item.dataset.channel = id;
    const count = points.reduce((sum, point) => sum + point.values[index], 0);
    item.append(el("b", "", number(count)));
    legend.append(item);
  }
  legend.append(el("span", "chart-unit", `${t(org ? "Organization requests" : "Local calls")} · UTC`));
  const max = Math.max(...points.flatMap(point => point.values));
  if (!max) {
    chart.append(el("p", "report-empty", t(org ? "No requests in this period." : "No local calls in this period.")));
    return;
  }
  const step = Math.ceil(max / 4);
  const plot = el("div", "plot");
  plot.dataset.period = period;
  for (let i = 0; i <= 4; i++) {
    const grid = el("div", "gridline");
    grid.style.bottom = `${i * 25}%`;
    grid.append(el("span", "", number(step * i)));
    plot.append(grid);
  }
  for (const [index, { date, values }] of points.entries()) {
    const group = el("div", "day-bars");
    const label = `${date} UTC · ${values.map((value, i) => `${channelName(ids[i])} ${number(value)}`).join(" · ")}`;
    group.tabIndex = index === points.length - 1 ? 0 : -1;
    group.setAttribute("role", "img");
    group.setAttribute("aria-label", label);
    group.onkeydown = event => {
      if (!["ArrowRight", "ArrowLeft"].includes(event.key)) return;
      const next = event.key === "ArrowRight" ? group.nextElementSibling : group.previousElementSibling;
      if (next?.classList.contains("day-bars")) {
        event.preventDefault();
        group.tabIndex = -1;
        next.tabIndex = 0;
        next.focus();
      }
    };
    const tip = el("span", "chart-tip", label);
    const x = (index + .5) / points.length;
    tip.style.setProperty("--x", `${-100 * x}%`);
    group.append(tip);
    values.forEach((value, i) => {
      const bar = el("span", "bar");
      bar.dataset.channel = ids[i];
      bar.style.height = `${100 * value / (step * 4)}%`;
      if (value) bar.style.minHeight = "2px";
      group.append(bar);
    });
    const tick = el("span", "tick", stamp(date));
    // Sparse labels on the month view keep the axes readable inside a sidebar.
    if (points.length > 8 && index !== points.length - 1 && (index % 5 || index > points.length - 5)) tick.hidden = true;
    if (index && index !== points.length - 1 && (points.length > 8 ? index % 10 : index % 2)) tick.classList.add("dense");
    if (!index) tick.classList.add("first");
    if (index === points.length - 1) tick.classList.add("last");
    group.append(tick);
    plot.append(group);
  }
  chart.append(plot);
}

function rowsTable(org, rows) {
  const table = el("table", `records-table ${org ? "org" : "local"}`);
  table.setAttribute("aria-labelledby", "records-title");
  const header = table.createTHead().insertRow();
  const columns = org ? ["Date", "Queries", "Fetch", "Select", "Extract", "Requests", "Credits", "Est. cost"]
    : ["Time", "Provider", "Strategy", "Status", "Results returned", "Latency"];
  columns.forEach((key, index) => header.append(el("th", "", t(key) + (!index ? " (UTC)" : ""))));
  const body = table.createTBody();
  for (const record of rows) {
    const row = body.insertRow();
    if (org) {
      for (const value of [record.date, ...["search", "fetch", "select", "extract", "requests", "credits"].map(key => number(record[key])), money(record.cost_usd)]) {
        row.insertCell().textContent = value;
      }
    } else {
      const { at, channel, strategy, success, elapsed_ms: ms } = record;
      const time = row.insertCell();
      time.textContent = `${stamp(at)} ${formatTime(at, true)}`;
      time.title = at;
      const source = el("span", "record-source", channelName(channel));
      source.dataset.channel = channel;
      source.prepend(icon(channel, "mark"));
      row.insertCell().append(source);
      row.insertCell().textContent = modeLabel(strategy);
      const status = el("span", success ? "success" : "failure", t(success ? "Success" : "Failed"));
      status.prepend(icon(success ? "check" : "x", "small"));
      row.insertCell().append(status);
      row.insertCell().textContent = success ? number(record.results) : "—";
      row.insertCell().textContent = ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(2)} s`;
    }
    for (const [index, cell] of [...row.cells].entries()) cell.dataset.label = header.cells[index].textContent;
  }
  return table;
}

function renderRecords(state, org, usage) {
  const dates = byId("date-filter");
  const filter = dates.value;
  dates.replaceChildren(new Option(t("All dates"), ""), ...(state.activity?.daily || []).slice().reverse().map(({ date }) => new Option(date, date)));
  if (filter && [...dates.options].some(option => option.value === filter)) dates.value = filter;
  byId("records-title").textContent = t(org ? "Daily organization usage" : "Call records");
  byId("record-filters").hidden = org;
  const offset = org ? state.orgOffset : state.offset;
  const all = org ? (usage?.daily || []).slice().reverse() : [];
  const rows = org ? all.slice(offset, offset + PAGE_SIZE) : state.activity?.records || [];
  const total = org ? all.length : state.activity?.total;
  const loading = org ? state.usageLoading : state.activityLoading;
  const list = byId("record-list");
  list.setAttribute("aria-busy", String(!!loading));
  byId("record-count").textContent = total == null || (org && !usage) ? "" : t("{n} records", { n: number(total) });
  const missing = org ? "No organization usage available." : !state.activity ? "Local records unavailable."
    : !state.activity.daily.some(day => day.exa.calls || day.keenable.calls) ? "New plugin searches will appear here." : "No matching calls.";
  list.replaceChildren(rows.length ? rowsTable(org, rows) : el("p", "report-empty", t(loading ? "Loading…" : missing)));
  byId("scope-note").textContent = t(org
    ? "30 days · All organization keys. Estimated at $0.004 per credit."
    : "30 days · One record per provider call. Queries and results are never saved.");
  byId("pagination").hidden = !(total > PAGE_SIZE);
  byId("page").textContent = `${1 + offset / PAGE_SIZE} / ${Math.ceil((total || 0) / PAGE_SIZE)}`;
  byId("prev").disabled = loading || !offset;
  byId("next").disabled = loading || offset + PAGE_SIZE >= total;
}

export function renderDashboard(state) {
  const loading = Boolean(state.refreshing || state.usageLoading || state.activityLoading);
  const latest = state.usageAt || state.activity?.generated_at || state.statusAt;
  byId("sync").disabled = loading || state.connection !== "Connected";
  byId("sync").setAttribute("aria-busy", String(loading));
  byId("last-sync").textContent = loading ? t("Loading…") : latest
    ? t("Updated {time}", { time: `${formatTime(latest, true)} UTC` }) : t("Waiting for Codex");
  const feedback = byId("dashboard-feedback");
  feedback.textContent = [state.catalogError, state.usageError, state.activityError,
    state.activity?.incomplete && "Some call records could not be read."
  ].filter(Boolean).map(message => t(message)).join(" ");
  feedback.hidden = !feedback.textContent;
  byId("providers").replaceChildren(...CHANNEL_ORDER.map(id => overview(state, id)));
  const usage = state.usage.get("keenable")?.usage;
  const org = state.scope === "org";
  byId("first-use").hidden = !state.activity || state.activity.incomplete || state.activity.daily.some(day => day.exa.calls || day.keenable.calls);
  renderTrend(state, org, usage);
  renderRecords(state, org, usage);
}
