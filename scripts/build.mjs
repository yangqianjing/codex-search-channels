import { mkdir } from "node:fs/promises";
import { build } from "esbuild";

await mkdir("plugins/search-channels/dist", { recursive: true });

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
