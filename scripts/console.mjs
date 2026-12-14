import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

// The App runs under a no-network CSP. Preview and distribution use the same single file.
export async function renderConsole() {
  const ui = new URL("../ui/", import.meta.url);
  const [html, css, script, manifest] = await Promise.all([
    readFile(new URL("search-console.html", ui), "utf8"),
    readFile(new URL("console.css", ui), "utf8"),
    build({
      absWorkingDir: fileURLToPath(ui),
      entryPoints: ["console.js"],
      bundle: true,
      write: false,
      charset: "utf8",
      format: "iife",
      target: "es2022",
    }),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);
  return html
    .replaceAll("{{version}}", JSON.parse(manifest).version)
    .replace("<!-- console:css -->", () => `<style>\n${css}</style>`)
    .replace("<!-- console:js -->", () => `<script>\n${script.outputFiles[0].text}</script>`);
}
