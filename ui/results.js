import { translate as t } from "./i18n.js";
import { filterResults, resultChannels, safeHttpUrl } from "./model.js";
import { action, byId, channelName, el, emptyState, icon, resultCount } from "./view.js";

function link(url, text, className) {
  const node = el("a", className, text);
  node.href = url;
  node.target = "_blank";
  node.rel = "noopener noreferrer";
  node.referrerPolicy = "no-referrer";
  return node;
}

function resultRow(item, index) {
  const row = el("article", "result");
  const top = el("div", "source-line");
  top.append(el("span", "rank", String(item.rank || index + 1).padStart(2, "0")));
  const url = safeHttpUrl(item.url);
  if (url) {
    const address = link(url, url.replace(/^https?:\/\/(www\.)?/, ""), "address");
    address.title = url;
    top.append(address);
  } else top.append(el("span", "address", t("Link unavailable")));
  const channels = resultChannels(item);
  for (const id of channels) {
    const badge = el("span", "provenance", channelName(id));
    badge.dataset.channel = id;
    badge.prepend(icon(id, "mark"));
    top.append(badge);
  }
  if (!channels.length) top.append(el("span", "", t("Unknown source")));
  const heading = el("h3");
  const title = item.title || t("Untitled result");
  if (url) {
    const anchor = link(url, title);
    anchor.append(icon("link"));
    heading.append(anchor);
  } else heading.textContent = title;
  row.append(top, heading);
  const snippet = String(item.snippet || "").trim();
  if (snippet) {
    const text = el("p", "result-snippet", snippet);
    row.append(text);
    if (snippet.length > 360 || snippet.split("\n").length > 5) {
      text.classList.add("clamped");
      const more = action("Show more", "plain", () => {
        const collapsed = text.classList.toggle("clamped");
        more.setAttribute("aria-expanded", String(!collapsed));
        more.textContent = t(collapsed ? "Show more" : "Show less");
        if (collapsed) more.scrollIntoView({ block: "nearest" });
      });
      more.setAttribute("aria-expanded", "false");
      row.append(more);
    }
  }
  const meta = el("div", "result-byline");
  if (item.author) meta.append(el("span", "", item.author));
  if (item.published_at) meta.append(el("span", "", item.published_at));
  if (item.provider_rank) meta.append(el("span", "", t("Source rank {rank}", { rank: item.provider_rank })));
  if (meta.childElementCount) row.append(meta);
  return row;
}

function issue(kind, info) {
  const note = el("p", "issue");
  note.dataset.tone = kind;
  const name = info.channel ? channelName(info.channel) : t(kind === "error" ? "Error" : "Warning");
  const code = info.code ? ` (${info.code})` : "";
  const text = `${name}${code} · ${t(info.message)}${info.retryable ? " " + t("Try again later.") : ""}`;
  note.append(icon("alert"), el("span", "", text));
  return note;
}

function sources(results, selected) {
  const choices = byId("result-source");
  const labels = { all: t("All sources"), exa: "Exa", keenable: "Keenable", both: t("Found by both") };
  choices.replaceChildren();
  let canFilter = false;
  for (const [id, label] of Object.entries(labels)) {
    const count = filterResults(results, id).length;
    if (count > 0 && count < results.length) canFilter = true;
    if (id === "all" || count > 0) choices.add(new Option(`${label} (${count})`, id));
  }
  choices.value = selected;
  if (choices.selectedIndex === -1) choices.value = "all";
  byId("result-filter").hidden = !canFilter;
  return filterResults(results, choices.value);
}

export function renderResults(view) {
  const area = byId("results-area");
  const summary = byId("results-summary");
  const initial = !view;
  byId("results").hidden = initial;
  byId("return-row").hidden = initial;
  byId("suggestions").hidden = !initial;
  byId("result-filter").hidden = true;
  area.replaceChildren();
  area.setAttribute("aria-busy", String(Boolean(view?.pending)));
  summary.textContent = "";
  if (initial) return;
  if (view.pending) {
    summary.textContent = t("Searching…");
    area.append(el("div", "skeleton"), el("div", "skeleton"));
    return;
  }
  const { results = [], errors = [], warnings = [], channels_used = [], elapsed_ms } = view.data;
  const failed = view.failed || errors.length > 0;
  const visible = sources(results, view.source);
  const parts = [resultCount(visible.length)];
  if (failed) parts.unshift(t(results.length ? "Partial results" : "Search failed"));
  if (channels_used.length) parts.push(channels_used.map(channelName).join(" + "));
  if (Number.isFinite(elapsed_ms)) parts.push(elapsed_ms < 1000 ? `${elapsed_ms} ms` : `${(elapsed_ms / 1000).toFixed(2)} s`);
  summary.textContent = parts.join(" · ");
  for (const error of errors) area.append(issue("error", error));
  for (const warning of warnings) area.append(issue("warning", warning));
  if (!results.length) {
    area.append(failed
      ? emptyState("Search failed", "Try again with the current query or change your filters.")
      : emptyState("No results found", "Try a broader query or remove a filter."));
    return;
  }
  visible.forEach((item, index) => area.append(resultRow(item, index)));
}
