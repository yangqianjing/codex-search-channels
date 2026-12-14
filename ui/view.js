import { translate as t } from "./i18n.js";

export const byId = id => document.getElementById(id);
export const channelName = id => ({ exa: "Exa", keenable: "Keenable" })[id] || t("Unknown source");
export const modeLabel = id => t(id[0].toUpperCase() + id.slice(1));
export const resultCount = count => t(count === 1 ? "1 result" : "{count} results", { count });

export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

const SVG = "http://www.w3.org/2000/svg";
export function icon(name, className = "") {
  const svg = document.createElementNS(SVG, "svg");
  svg.setAttribute("class", `icon ${className}`);
  svg.setAttribute("aria-hidden", "true");
  const use = document.createElementNS(SVG, "use");
  use.setAttribute("href", `#i-${name}`);
  svg.append(use);
  return svg;
}

export function action(label, className, handler) {
  const button = el("button", className, t(label));
  button.type = "button";
  button.addEventListener("click", handler);
  return button;
}

export function emptyState(title, subtitle) {
  const container = el("div", "no-results");
  container.append(el("h3", "", t(title)), el("p", "", t(subtitle)));
  return container;
}

export function formatTime(value, utc = false) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return "";
  return date.toLocaleTimeString(document.documentElement.lang, {
    hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    ...(utc ? { timeZone: "UTC", second: "2-digit" } : {})
  });
}
