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

// Two families of curves represent the channels. Draw once, with no animation loop.
export function drawSignal() {
  const signal = byId("signal");
  for (const color of ["sky", "iris"]) {
    for (let i = 0; i < 23; i++) {
      const a = i / 22;
      const path = document.createElementNS(SVG, "path");
      const curve = color === "sky"
        ? `M0 84 C150 ${97 - 50*a} 196 ${160 - 75*a} 302 ${108 - 66*a} S416 ${-24 + 222*a} 538 ${72 + 48*a} S696 ${22 + 68*a} 880 86`
        : `M0 80 C132 ${68 + 64*a} 232 ${4 + 49*a} 344 ${62 + 48*a} S478 ${196 - 225*a} 598 ${110 - 57*a} S738 ${85 + 48*a} 880 82`;
      path.setAttribute("d", curve);
      path.setAttribute("stroke", `url(#${color})`);
      path.setAttribute("stroke-width", i === 0 ? "1.45" : "0.95");
      path.setAttribute("opacity", i === 0 ? ".96" : String(.3 + .42 * a));
      signal.append(path);
    }
  }
}
