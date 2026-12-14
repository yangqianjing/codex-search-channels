import { appendFile, mkdir, readFile, readdir, unlink } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { z } from "zod";
import { activityRecordSchema, type activityInputShape } from "./schemas.js";

export type ActivityRecord = z.infer<typeof activityRecordSchema>;
type ActivityFilter = z.infer<z.ZodObject<typeof activityInputShape>>;
const DAYS = 30;
const dayAt = (now: number, ago: number) => new Date(now - ago * 86_400_000).toISOString().slice(0, 10);
const logName = (date: string) => `calls-${date}.jsonl`;

// A process can share the same append-only day files with other Codex windows.
// Neither a query nor any part of a provider response belongs in the ledger.
export function createActivityStore(directory: string, clock = Date.now) {
  let lastPruned = "";

  async function record(call: ActivityRecord) {
    const safe = activityRecordSchema.parse(call);
    const now = clock();
    const today = dayAt(now, 0);
    const oldest = dayAt(now, DAYS - 1);
    const date = safe.at.slice(0, 10);
    if (date < oldest || date > today) return;
    await mkdir(directory, { recursive: true, mode: 0o700 });
    // Delimit both ends so a truncated write cannot consume the next valid record.
    await appendFile(join(directory, logName(date)), `\n${JSON.stringify(safe)}\n`, { mode: 0o600 });
    if (lastPruned === today) return;
    lastPruned = today;
    try {
      for (const file of await readdir(directory, { withFileTypes: true })) {
        if (file.isFile() && /^calls-\d{4}-\d{2}-\d{2}\.jsonl$/.test(file.name) && file.name < logName(oldest)) {
          await unlink(join(directory, file.name)).catch((error: NodeJS.ErrnoException) => {
            if (error.code !== "ENOENT") throw error;
          });
        }
      }
    } catch {
      // Retry retention maintenance on the next write, without invalidating this call.
      lastPruned = "";
    }
  }

  async function read(filter: ActivityFilter = {}) {
    const now = clock();
    const daily = Array.from({ length: DAYS }, (_, index) => ({
      date: dayAt(now, DAYS - 1 - index),
      exa: { calls: 0, successes: 0 },
      keenable: { calls: 0, successes: 0 },
    }));
    const records: ActivityRecord[] = [];
    const { limit = 10, offset = 0 } = filter;
    let total = 0;
    let incomplete = false;
    const files = await readdir(directory, { withFileTypes: true }).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
    const names = new Set(files.filter(file => file.isFile()).map(file => file.name));
    for (const day of [...daily].reverse()) {
      const file = logName(day.date);
      if (!names.has(file)) continue;
      const lines = (await readFile(join(directory, file), "utf8")).split("\n");
      const matches: ActivityRecord[] = [];
      for (const line of lines) {
        if (!line) continue;
        let row: ActivityRecord;
        try {
          row = activityRecordSchema.parse(JSON.parse(line));
        } catch {
          incomplete = true;
          continue;
        }
        if (row.at.slice(0, 10) !== day.date) {
          incomplete = true;
          continue;
        }
        day[row.channel].calls++;
        if (row.success) day[row.channel].successes++;
        if (filter.channel && filter.channel !== row.channel) continue;
        if (filter.date && filter.date !== day.date) continue;
        if (filter.outcome && (filter.outcome === "success") !== row.success) continue;
        matches.push(row);
      }
      if (records.length < limit && total + matches.length > offset) {
        matches.sort((a, b) => b.at.localeCompare(a.at));
        const from = Math.max(0, offset - total);
        records.push(...matches.slice(from, from + limit - records.length));
      }
      total += matches.length;
    }
    return { generated_at: new Date(now).toISOString(), incomplete, daily, total, records };
  }

  return { read, record };
}

export const activity = createActivityStore(
  join(process.env.CODEX_HOME || join(homedir(), ".codex"), "search-channels", "usage")
);
