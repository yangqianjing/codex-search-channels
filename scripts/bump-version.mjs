import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

const requested = (process.argv[2] ?? "").replace(/^v/, "").trim();
if (!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(requested)) {
  throw new Error("Usage: npm run bump-version -- <semver> (for example 0.2.0)");
}

const root = process.cwd();
const updates = [];

async function updateJson(relativePath, update) {
  const path = join(root, relativePath);
  const manifest = JSON.parse(await readFile(path, "utf8"));
  update(manifest);
  await writeFile(path, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  updates.push(relativePath);
}

await updateJson("package.json", (manifest) => {
  manifest.version = requested;
});
await updateJson("package-lock.json", (lock) => {
  lock.version = requested;
  if (lock.packages?.[""]) lock.packages[""].version = requested;
});
await updateJson("plugins/search-channels/plugin.json", (manifest) => {
  manifest.version = requested;
});
await updateJson("plugins/search-channels/.codex-plugin/plugin.json", (manifest) => {
  manifest.version = requested;
});

const versionPath = join(root, "src", "version.ts");
await writeFile(
  versionPath,
  `export const PLUGIN_VERSION = "${requested}";\n`,
  "utf8"
);
updates.push("src/version.ts");

for (const relativePath of ["ui/search-console.html", "ui/console-harness.html"]) {
  const path = join(root, relativePath);
  const source = await readFile(path, "utf8").catch(() => undefined);
  if (source === undefined) continue;
  const next = source
    .replace(/const VISUAL_VERSION = "[^"]+";/, `const VISUAL_VERSION = "${requested}";`)
    .replace(/version: "\d+\.\d+\.\d+(?:-[^"]+)?",(?=\r?\n\s+generated_at:)/, `version: "${requested}",`)
    .replace(/(<span class="version-label" id="version-label">)v[^<]+(<\/span>)/, `$1v${requested}$2`)
    .replace(/(<code id="footer-version">)v[^<]+(<\/code>)/, `$1v${requested}$2`);
  if (next === source) continue;
  await writeFile(path, next, "utf8");
  updates.push(relativePath);
}

console.log(`Updated version to ${requested} in:`);
for (const file of updates) console.log(`- ${file}`);
console.log("Add a CHANGELOG.md entry, then run npm run check.");
