import {
  createBridge, extractIsError, extractStructuredContent, isConsolePayload, isListPayload,
  isSearchPayload, toolErrorMessage
} from "./bridge.js";
import { languageOf, translate as t, translatePage } from "./i18n.js";
import { catalogDefaults, CHANNEL_ORDER, defaults, normalizeChannel, normalizeUsage, readConfig, validate } from "./model.js";
import { renderChannels, renderHistory, renderStrategy } from "./panels.js";
import { PAGE_SIZE, renderDashboard } from "./dashboard.js";
import { renderResults } from "./results.js";
import { byId, channelName, modeLabel } from "./view.js";

const form = byId("search-form");
const query = byId("search-query");
const drawer = byId("drawer");
const filters = byId("advanced-panel");
const bridge = createBridge(byId("version-label").textContent.slice(1));
const systemTheme = matchMedia("(prefers-color-scheme: dark)");
const state = {
  connection: bridge.hostAvailable ? "Connecting" : "Preview",
  language: languageOf(new URLSearchParams(location.search).get("lang")) || languageOf(navigator.language) || "en",
  channels: new Map(CHANNEL_ORDER.map(id => [id, normalizeChannel({ id })])),
  scope: "local", period: 7, offset: 0, orgOffset: 0, activityRequestId: 0, usageRequestId: 0,
  defaults, guidance: [], descriptions: {}, usage: new Map(), history: [], view: null
};

function config() {
  return readConfig(new FormData(form));
}

function resizeQuery() {
  if (byId("manual").hidden) return;
  byId("shortcut").hidden = !!query.value;
  byId("clear-query").hidden = !query.value;
  query.style.height = "auto";
  query.style.height = `${query.scrollHeight}px`;
  byId("query-count").textContent = query.value.length > 3500 ? `${query.value.length} / 4000` : "";
}

function syncForm() {
  const input = config();
  const preferred = input.channel_mode === "preferred";
  const max = input.max_results;
  byId("max-results-output").textContent = max;
  byId("objective-count").textContent = `${byId("objective").value.length} / 1000`;
  byId("mode-note").textContent = t(preferred ? "Try other available channels if there are no results." : "Only use the selected channels.");
  byId("depth-text").textContent = modeLabel(input.strategy);
  byId("depth-icon").setAttribute("href", `#i-${input.strategy}`);
  byId("strategy").title = t(state.descriptions[input.strategy] || "Search depth");
  const changes = ["include_domains", "exclude_domains", "published_after", "published_before", "objective"].filter(key => input[key]).length
    + Number(max !== state.defaults.max_results) + Number(input.channel_mode !== state.defaults.channel_mode);
  byId("filter-count").hidden = !changes;
  byId("filter-count").textContent = changes;
  const sources = input.channels;
  const missing = sources.filter(id => state.channels.get(id).available === false);
  for (const [id, channel] of state.channels) {
    const label = byId(`channel-${id}`).parentElement;
    label.dataset.state = channel.available === false ? "unavailable" : "";
    label.title = [channel.label, t(channel.available == null ? "Waiting for Codex" : channel.available ? "Available" : "Unavailable"), channel.strategies[input.strategy]].join(" · ");
  }
  const note = byId("channel-note");
  note.toggleAttribute("data-warn", !!missing.length || !sources.length);
  const count = t(max === 1 ? "Up to 1 result" : "Up to {count} results", { count: max });
  if (!sources.length) note.textContent = t("No channels selected");
  else if (missing.length) {
    note.textContent = `${missing.map(channelName).join(", ")} ${t("Unavailable")} · ${t(preferred ? "Fallback enabled" : "Strict search requires all selected channels.")}`;
  } else {
    note.textContent = [sources.length === 2 ? t("Both channels") : channelName(sources[0]), t(preferred ? "Fallback enabled" : "Strict mode"), count].join(" · ");
  }
  const pending = Boolean(state.view?.pending);
  const submit = byId("search-button");
  submit.disabled = state.connection !== "Connected" || pending;
  submit.setAttribute("aria-busy", String(pending));
  submit.querySelector("use").setAttribute("href", pending ? "#i-refresh" : "#i-enter");
  byId("search-button-text").textContent = t(pending ? "Searching…" : "Search");
  byId("new-search").disabled = pending;
}

function setFilters(open) {
  filters.hidden = !open;
  byId("filters-toggle").setAttribute("aria-expanded", String(open));
  if (open) window.scrollTo(0, 0);
  else if (!state.view) window.scrollTo(0, 0);
}

function applyConfig(input) {
  for (const id of CHANNEL_ORDER) byId(`channel-${id}`).checked = input.channels.includes(id);
  for (const key of ["query", "channel_mode", "strategy", "max_results", "include_domains", "exclude_domains", "published_after", "published_before", "objective"]) {
    const value = input[key];
    form.elements.namedItem(key).value = Array.isArray(value) ? value.join(", ") : value ?? "";
  }
  clearError();
  resizeQuery();
  syncForm();
}

function clearError() {
  byId("form-validation").hidden = true;
  form.querySelector("[aria-invalid]")?.removeAttribute("aria-invalid");
}

function showError([name, message]) {
  const field = name === "channels" ? byId("channel-exa") : form.elements.namedItem(name);
  if (filters.contains(field)) setFilters(true);
  const error = byId("form-validation");
  error.hidden = false;
  error.textContent = t(message);
  field.setAttribute("aria-invalid", "true");
  field.focus();
}

function showPage(manual) {
  byId("dashboard").hidden = manual;
  byId("manual").hidden = !manual;
  byId("dashboard-toggle").setAttribute("aria-pressed", String(!manual));
  byId("manual-toggle").setAttribute("aria-pressed", String(manual));
  window.scrollTo(0, 0);
  if (manual) {
    resizeQuery();
    query.focus();
  } else {
    renderDashboard(state);
    void refreshActivity();
    if (state.searchCompleted) {
      state.searchCompleted = false;
      void refreshUsage();
    }
  }
}

function setConnection(connection) {
  state.connection = connection;
  byId("connection").dataset.state = connection.toLowerCase();
  byId("connection-status").textContent = t(connection);
  byId("connection").title = t(connection);
  const banner = byId("host-banner");
  banner.hidden = connection === "Connected" || connection === "Connecting";
  banner.textContent = t(connection === "Preview" ? "Open Search Channels in Codex to load usage and call records." : "Connection failed. Reopen Search Channels in Codex.");
  syncForm();
}

function applyLanguage() {
  translatePage(state.language);
  for (const lang of ["en", "zh"]) byId(`language-${lang}`).setAttribute("aria-pressed", String(state.language === lang));
  setConnection(state.connection);
  resizeQuery();
  if (!byId("form-validation").hidden) {
    const error = validate(config());
    if (error) byId("form-validation").textContent = t(error[1]);
  }
  renderResults(state.view);
  renderPanel();
}

function applyHostContext(raw) {
  const context = raw?.hostContext || raw?.host_context || raw?.context || raw || {};
  const theme = String(context.theme || context.colorScheme || context.color_scheme).toLowerCase();
  if (["dark", "light"].includes(theme)) state.theme = theme;
  document.documentElement.dataset.theme = state.theme || (systemTheme.matches ? "dark" : "light");
  const language = languageOf(context.locale || context.language || context.lang);
  if (!state.languageLocked && language && language !== state.language) {
    state.language = language;
    applyLanguage();
  }
}

function updateCatalog(data) {
  for (const raw of data.channels) {
    const channel = normalizeChannel(raw);
    if (channel) state.channels.set(channel.id, channel);
  }
  if (data.version) byId("version-label").textContent = `v${data.version}`;
  if (Array.isArray(data.guidance)) state.guidance = data.guidance;
  if (data.strategies) state.descriptions = data.strategies;
  state.defaults = catalogDefaults(data, state.defaults);
  if (!state.edited) applyConfig(state.defaults);
  state.statusAt = data.generated_at || new Date().toISOString();
  state.catalogError = "";
  syncForm();
  renderPanel();
}

async function callTool(name, args = {}, timeout = 30000) {
  const raw = await bridge.request("tools/call", { name, arguments: args }, timeout);
  const data = extractStructuredContent(raw);
  const failed = extractIsError(raw);
  if (failed && !(name === "search_web" && isSearchPayload(data))) throw new Error(toolErrorMessage(raw));
  if (!data) throw new Error("The host returned an unexpected response.");
  return { data, failed };
}

async function refreshChannels() {
  if (state.refreshing || state.connection !== "Connected") return;
  state.refreshing = true;
  renderPanel();
  try {
    const { data } = await callTool("list_search_channels");
    if (!isListPayload(data) && !isConsolePayload(data)) throw new Error();
    updateCatalog(data);
  } catch {
    state.catalogError = "Could not refresh channel status.";
  } finally {
    state.refreshing = false;
    renderPanel();
  }
}

async function refreshUsage() {
  if (state.connection !== "Connected") return;
  const id = ++state.usageRequestId;
  state.usageLoading = true;
  state.usageError = "";
  renderPanel();
  try {
    const { data } = await callTool("get_channel_usage");
    if (id !== state.usageRequestId) return;
    const channels = data.channels.map(normalizeUsage).filter(Boolean);
    if (!channels.length) throw new Error();
    state.usage = new Map(channels.map(item => [item.id, item]));
    state.usageAt = data.generated_at || new Date().toISOString();
    state.orgOffset = 0;
    chooseScope();
  } catch {
    if (id !== state.usageRequestId) return;
    state.usageError = "Could not load usage.";
    state.usageAt = "";
    state.usage.clear();
  } finally {
    if (id === state.usageRequestId) {
      state.usageLoading = false;
      renderPanel();
    }
  }
}

function chooseScope() {
  if (state.scopeChosen || (!state.activity && !state.activityError) || !state.usageAt) return;
  const hasCalls = state.activity?.daily.some(day => day.exa.calls || day.keenable.calls);
  if (!hasCalls && state.usage.get("keenable")?.usage?.daily.length) state.scope = "org";
  state.scopeChosen = true;
}

async function refreshActivity(offset = 0) {
  if (state.connection !== "Connected") return;
  const id = ++state.activityRequestId;
  const args = { offset, limit: PAGE_SIZE };
  for (const [key, field] of [["channel", "source-filter"], ["outcome", "outcome-filter"], ["date", "date-filter"]]) {
    if (byId(field).value) args[key] = byId(field).value;
  }
  state.activityLoading = true;
  state.activityError = "";
  renderPanel();
  try {
    const { data } = await callTool("get_search_activity", args);
    if (id !== state.activityRequestId) return;
    if (!Array.isArray(data.records) || !Array.isArray(data.daily) || !Number.isInteger(data.total)) throw new Error();
    const expiredDate = args.date && !data.daily.some(day => day.date === args.date);
    if (expiredDate) byId("date-filter").value = "";
    if (expiredDate || (offset && offset >= data.total)) return refreshActivity();
    state.activity = data;
    state.offset = offset;
  } catch {
    if (id !== state.activityRequestId) return;
    state.activityError = "Could not read local search activity.";
    state.activity = null;
  } finally {
    if (id === state.activityRequestId) {
      state.activityLoading = false;
      chooseScope();
      renderPanel();
    }
  }
}

function syncDashboard() {
  void refreshChannels();
  void refreshUsage();
  void refreshActivity();
}

async function loadStrategy() {
  if (state.strategyLoading || state.connection !== "Connected") return;
  state.strategyError = "";
  state.strategyLoading = true;
  renderPanel();
  try {
    const { data } = await callTool("get_search_strategy");
    if (typeof data.content !== "string") throw new Error();
    state.strategyDoc = data;
  } catch {
    state.strategyError = "Could not load the strategy.";
  } finally {
    state.strategyLoading = false;
    renderPanel();
  }
}

function renderPanel() {
  if (!byId("dashboard").hidden) renderDashboard(state);
  if (!drawer.open) return;
  byId("drawer-title").textContent = t(byId(`${state.panel}-toggle`).dataset.label);
  if (state.panel === "usage") renderChannels(state);
  if (state.panel === "history") renderHistory(state, restoreSearch);
  if (state.panel === "strategy") renderStrategy(state);
}

function loadPanel() {
  if (!drawer.open) return;
  if (state.panel === "usage" && !state.usageLoading && (!state.usageAt || state.usageError)) void refreshUsage();
  if (state.panel === "strategy" && !state.strategyDoc) void loadStrategy();
  renderPanel();
}

function openPanel(panel) {
  state.panel = panel;
  for (const section of byId("drawer-body").children) section.hidden = section.id !== `${panel}-panel`;
  byId("drawer-title").textContent = t(byId(`${panel}-toggle`).dataset.label);
  drawer.showModal();
  byId("drawer-body").scrollTop = 0;
  loadPanel();
}

function restoreSearch(input, run) {
  drawer.close();
  state.edited = true;
  setFilters(false);
  applyConfig(input);
  if (run) return executeSearch();
  setView(null);
  query.focus();
  const toast = byId("toast");
  toast.hidden = false;
  toast.textContent = t("Search restored.");
  clearTimeout(state.toastTimer);
  state.toastTimer = setTimeout(() => { toast.hidden = true; }, 1800);
}

function setView(view) {
  state.view = view;
  renderResults(view);
  syncForm();
  renderPanel();
}

async function executeSearch() {
  if (state.view?.pending || state.connection !== "Connected") return;
  const input = config();
  clearError();
  const error = validate(input);
  if (error) return showError(error);
  setFilters(false);
  const signature = JSON.stringify(input);
  const entry = { signature, config: input, time: Date.now() };
  state.history = [entry, ...state.history.filter(item => item.signature !== signature)].slice(0, 6);
  setView({ pending: true });
  window.scrollTo(0, 0);
  try {
    const { data, failed } = await callTool("search_web", input, 180000);
    if (!isSearchPayload(data)) throw new Error("The host returned an unexpected response.");
    entry.count = data.results.length;
    setView({ data, failed, source: "all" });
    if (byId("manual").hidden) {
      void refreshActivity();
      void refreshUsage();
    } else state.searchCompleted = true;
  } catch (error) {
    setView({ data: { errors: [{ message: error.message }] }, failed: true, source: "all" });
  }
}

async function initialize() {
  if (!bridge.hostAvailable) return;
  try {
    const result = await bridge.initialize();
    applyHostContext(result);
    setConnection("Connected");
    void refreshActivity();
    void refreshUsage();
    loadPanel();
    // Some sidebar hosts initialize without sending the open-tool payload.
    setTimeout(() => { if (!state.statusAt) void refreshChannels(); }, 450);
  } catch {
    setConnection("Offline");
    renderPanel();
  }
}

bridge.setHandlers({
  onHostContext: applyHostContext,
  onToolResult(raw) {
    const data = extractStructuredContent(raw);
    if (isConsolePayload(data) || isListPayload(data)) updateCatalog(data);
    if (isSearchPayload(data) && !state.view?.pending) {
      setView({ data, failed: extractIsError(raw), source: "all" });
      if (!byId("dashboard").hidden) void refreshActivity();
    }
  }
});

form.addEventListener("submit", event => { event.preventDefault(); void executeSearch(); });
form.addEventListener("input", event => {
  state.edited = true;
  clearError();
  if (event.target === query) resizeQuery();
  else syncForm();
});
query.addEventListener("keydown", event => {
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
    event.preventDefault();
    void executeSearch();
  }
});
document.addEventListener("keydown", event => {
  if (drawer.open || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
  if (event.key === "/" && !event.target.matches("input, textarea, select")) {
    event.preventDefault();
    showPage(true);
  } else if (event.key === "Escape" && !byId("manual").hidden && !filters.hidden) {
    setFilters(false);
    byId("filters-toggle").focus();
  }
});
byId("clear-query").onclick = () => {
  query.value = "";
  clearError();
  resizeQuery();
  query.focus();
};
byId("filters-toggle").onclick = () => setFilters(filters.hidden);
byId("done-filters").onclick = () => { setFilters(false); query.focus(); };
byId("reset-filters").onclick = () => {
  const { channels, strategy } = config();
  applyConfig({ ...state.defaults, channels, strategy, query: query.value });
};
byId("new-search").onclick = () => {
  setView(null);
  setFilters(false);
  applyConfig(state.defaults);
  window.scrollTo(0, 0);
  query.focus();
};
byId("result-source").onchange = event => {
  state.view.source = event.target.value;
  renderResults(state.view);
};
for (const button of document.querySelectorAll("[data-panel]")) button.onclick = () => openPanel(button.dataset.panel);
byId("close-drawer").onclick = () => drawer.close();
drawer.addEventListener("click", event => { if (event.target === drawer) drawer.close(); });
byId("clear-history").onclick = () => { state.history = []; renderPanel(); };
byId("refresh-button").onclick = syncDashboard;
byId("sync").onclick = syncDashboard;
byId("dashboard-toggle").onclick = () => showPage(false);
byId("manual-toggle").onclick = () => showPage(true);
for (const [id, period] of [["week", 7], ["month", 30]]) {
  byId(id).onclick = () => { state.period = period; renderDashboard(state); };
}
for (const scope of ["local", "org"]) {
  byId(`${scope}-scope`).onclick = () => {
    state.scopeChosen = true;
    state.scope = scope;
    renderDashboard(state);
  };
}
for (const id of ["source-filter", "outcome-filter", "date-filter"]) {
  byId(id).onchange = () => { void refreshActivity(); };
}
for (const [id, direction] of [["prev", -1], ["next", 1]]) {
  byId(id).onclick = async () => {
    if (state.scope === "org") {
      state.orgOffset += direction * PAGE_SIZE;
      renderDashboard(state);
    } else await refreshActivity(state.offset + direction * PAGE_SIZE);
    byId("records-title").focus({ preventScroll: true });
    byId("records").scrollIntoView({ block: "nearest" });
  };
}
byId("retry-strategy").onclick = loadStrategy;
for (const lang of ["en", "zh"]) {
  byId(`language-${lang}`).onclick = () => {
    state.language = lang;
    state.languageLocked = true;
    applyLanguage();
  };
}
systemTheme.addEventListener("change", () => applyHostContext({}));
window.addEventListener("resize", resizeQuery);
applyHostContext({});
applyLanguage();
void initialize();
