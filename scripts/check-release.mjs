import { readFile } from "node:fs/promises";
import { join } from "node:path";

const root = process.cwd();
const packageManifest = JSON.parse(
  await readFile(join(root, "package.json"), "utf8")
);
const tag = process.argv[2] ?? process.env.GITHUB_REF_NAME ?? "";
const expectedTag = `v${packageManifest.version}`;

if (!tag) {
  throw new Error("Pass a release tag or set GITHUB_REF_NAME.");
}
if (tag !== expectedTag) {
  throw new Error(
    `Release tag ${tag} does not match package version ${packageManifest.version}; expected ${expectedTag}. Run npm run bump-version first.`
  );
}

console.log(`Release version check passed: ${tag}`);
