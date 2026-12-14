import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { build } from "esbuild";
import { renderConsole } from "./console.mjs";

await mkdir("plugins/search-channels/dist", { recursive: true });
await mkdir("plugins/search-channels/ui", { recursive: true });
await mkdir("plugins/search-channels/assets", { recursive: true });
await writeFile("plugins/search-channels/ui/search-console.html", await renderConsole(), "utf8");
await copyFile("plugins/search-channels/skills/search-router/SKILL.md", "plugins/search-channels/ui/search-strategy.md");
await copyFile("assets/icon.svg", "plugins/search-channels/assets/icon.svg");
await copyFile("assets/icon-dark.svg", "plugins/search-channels/assets/icon-dark.svg");

await build({
  entryPoints: ["src/index.ts"],
  outfile: "plugins/search-channels/dist/server.mjs",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  banner: { js: "#!/usr/bin/env node" },
  legalComments: "eof",
  sourcemap: false,
  minify: false,
  logLevel: "info",
});
