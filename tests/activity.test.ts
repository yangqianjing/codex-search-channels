import test from "node:test";
import assert from "node:assert/strict";
import { appendFile, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createActivityStore, type ActivityRecord } from "../src/activity.js";

const now = Date.parse("2026-12-14T06:00:00.000Z");
const make = (overrides: Partial<ActivityRecord> = {}): ActivityRecord => ({
  at: "2026-12-14T05:00:00.000Z", channel: "exa", strategy: "balanced",
  success: true, results: 8, elapsed_ms: 400, ...overrides,
});

async function withStore(run: (store: ReturnType<typeof createActivityStore>, dir: string) => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), "search-channel-activity-"));
  try { await run(createActivityStore(dir, () => now), dir); }
  finally {
    // Clean only this test's own freshly allocated temporary directory.
    assert.equal(dir.startsWith(join(tmpdir(), "search-channel-activity-")), true);
    await rm(dir, { recursive: true, force: true });
  }
}

test("activity store aggregates each provider, retains only 30 UTC days, and never writes queries", async () =>
  withStore(async (store, dir) => {
    const extra = { ...make(), query: "PRIVATE_INPUT", url: "https://example.test/private", message: "private" };
    await store.record(extra);
    await store.record(make({ channel: "keenable", success: false, results: 0 }));
    await store.record(make({ at: "2026-11-14T23:59:00.000Z", channel: "exa" }));
    await store.record(make({ at: "2026-11-13T12:00:00.000Z" }));
    const result = await store.read({ limit: 10 });
    assert.equal(result.daily.length, 30);
    assert.equal(result.daily[0]?.date, "2026-11-15");
    assert.equal(result.daily.at(-1)?.exa.calls, 1);
    assert.equal(result.daily.at(-1)?.keenable.successes, 0);
    assert.equal(result.records.length, 2);
    assert.equal(result.records[0]?.channel, "exa");
    const contents = await readFile(join(dir, "calls-2026-12-14.jsonl"), "utf8");
    assert.doesNotMatch(contents, /query|private|message|url/i);
    assert.deepEqual(JSON.parse(contents.split("\n").find(Boolean)!), make());
  })
);

test("activity records paginate newest first and filter outcomes without changing daily totals", async () =>
  withStore(async store => {
    for (let i = 0; i < 13; i++) {
      await store.record(make({
        at: new Date(now - i * 1000).toISOString(),
        channel: i % 2 ? "exa" : "keenable",
        success: i % 3 !== 0,
      }));
    }
    const first = await store.read({ limit: 5 });
    const second = await store.read({ limit: 5, offset: 5 });
    assert.equal(first.total, 13);
    assert.equal(first.records.length, 5);
    assert.equal(second.records.length, 5);
    assert.ok(first.records[0]!.at > second.records[0]!.at);
    const failures = await store.read({ outcome: "failure", limit: 50 });
    assert.equal(failures.total, 5);
    assert.ok(failures.records.every(record => !record.success));
    assert.equal(failures.daily.at(-1)?.exa.calls, 6);
    assert.equal(failures.daily.at(-1)?.keenable.calls, 7);
  })
);

test("activity store omits future and expired calls", async () =>
  withStore(async store => {
    await store.record(make({ at: "2026-11-14T23:59:00.000Z" }));
    await store.record(make({ at: "2026-12-15T00:00:00.000Z" }));
    assert.equal((await store.read()).total, 0);
  })
);

test("newest records come first across UTC dates and separate store instances", async () =>
  withStore(async (store, dir) => {
    const other = createActivityStore(dir, () => now);
    const old = make({ at: "2026-11-15T00:00:00.000Z", channel: "keenable" });
    const yesterday = make({ at: "2026-12-13T23:59:59.999Z" });
    await Promise.all([store.record(old), other.record(yesterday), store.record(make())]);
    const page = await other.read({ offset: 1, limit: 2 });
    assert.deepEqual(page.records, [yesterday, old]);
    assert.equal(page.daily[0]?.keenable.calls, 1);
    assert.equal(page.total, 3);
    assert.deepEqual((await store.read({ date: "2026-12-13", channel: "exa" })).records, [yesterday]);
    assert.equal((await store.read({ date: "2026-12-13", channel: "keenable" })).total, 0);
    await Promise.all([store.record(make()), other.record(make())]);
    assert.equal((await store.read()).total, 5);
    await appendFile(join(dir, "calls-2026-12-14.jsonl"), "truncated-record");
    const newest = make({ channel: "keenable", at: new Date(now).toISOString() });
    await store.record(newest);
    const recovered = await store.read();
    assert.equal(recovered.incomplete, true);
    assert.equal(recovered.total, 6);
    assert.equal(recovered.daily.at(-1)?.keenable.calls, 1);
    assert.equal(recovered.daily.reduce((sum, day) => sum + day.keenable.calls, 0), 2);
    assert.deepEqual(recovered.records.filter(row => row.channel === "keenable"), [newest, old]);
  })
);

test("retention removes expired logs only and damaged records are flagged", async () =>
  withStore(async (store, dir) => {
    await writeFile(join(dir, "calls-2026-11-14.jsonl"), "expired");
    await writeFile(join(dir, "notes.txt"), "keep");
    await store.record(make());
    const files = (await readdir(dir)).sort();
    assert.deepEqual(files, ["calls-2026-12-14.jsonl", "notes.txt"]);
    await appendFile(join(dir, "calls-2026-12-14.jsonl"), 'broken\n{"query":"ignored"}\n');
    const page = await store.read();
    assert.deepEqual(page.records, [make()]);
    assert.equal(page.incomplete, true);
  })
);
