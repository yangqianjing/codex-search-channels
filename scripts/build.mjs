import { copyFile, mkdir } from "node:fs/promises";
import { build } from "esbuild";

await mkdir("plugins/search-channels/dist", { recursive: true });
await mkdir("plugins/search-channels/ui", { recursive: true });
await mkdir("plugins/search-channels/assets", { recursive: true });
await copyFile("ui/search-console.html", "plugins/search-channels/ui/search-console.html");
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
