import { readdir, readFile } from "node:fs/promises";
import { extname, join, relative } from "node:path";

const root = process.cwd();
const ignoredDirectories = new Set([".git", "node_modules", "coverage"]);
const textExtensions = new Set([
  "",
  ".bat",
  ".cmd",
  ".css",
  ".example",
  ".html",
  ".js",
  ".json",
  ".md",
  ".mjs",
  ".ps1",
  ".sh",
  ".toml",
  ".ts",
  ".txt",
  ".yaml",
  ".yml",
]);

const patterns = [
  { name: "Keenable API key", expression: /keen_[a-z0-9_-]{20,}/gi },
  { name: "Exa API key", expression: /exa_[a-z0-9_-]{20,}/gi },
  {
    name: "Populated API key assignment",
    expression:
      /(?:EXA_API_KEY|KEENABLE_API_KEY|EXA_SERVICE_KEY)[^\r\n]{0,50}?(?:=|:)\s*["']([a-z0-9_-]{20,})["']/gi,
  },
  {
    name: "Private key block",
    expression: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g,
  },
];

async function collectFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) {
        files.push(...(await collectFiles(join(directory, entry.name))));
      }
      continue;
    }
    if (entry.isFile() && textExtensions.has(extname(entry.name).toLowerCase())) {
      files.push(join(directory, entry.name));
    }
  }
  return files;
}

const findings = [];
for (const file of await collectFiles(root)) {
  const contents = await readFile(file, "utf8").catch(() => undefined);
  if (contents === undefined) continue;

  for (const pattern of patterns) {
    pattern.expression.lastIndex = 0;
    if (pattern.expression.test(contents)) {
      findings.push({ file: relative(root, file), pattern: pattern.name });
    }
  }
}

if (findings.length > 0) {
  console.error("Potential secrets were found:");
  for (const finding of findings) {
    console.error(`- ${finding.file}: ${finding.pattern}`);
  }
  process.exitCode = 1;
} else {
  console.log("Secret scan passed.");
}
