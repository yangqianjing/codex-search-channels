import { readFile } from "node:fs/promises";
import { PLUGIN_VERSION } from "./version.js";

const STRATEGY_DOCUMENT_URL = new URL("../ui/search-strategy.md", import.meta.url);

export interface SearchStrategyDocument {
  title: string;
  source: string;
  version: string;
  read_only: true;
  content: string;
  loaded_at: string;
}

export async function getSearchStrategyDocument(): Promise<SearchStrategyDocument> {
  const content = (await readFile(STRATEGY_DOCUMENT_URL, "utf8")).trim();
  return {
    title: "Search Router",
    source: "skills/search-router/SKILL.md",
    version: PLUGIN_VERSION,
    read_only: true,
    content,
    loaded_at: new Date().toISOString(),
  };
}