import test from "node:test";
import assert from "node:assert/strict";
import { formatUsageText, type UsageSnapshot } from "../src/usage.js";

test("formatUsageText reports balance and usage without exposing secrets", () => {
  const snapshot: UsageSnapshot = {
    generated_at: "2026-12-12T00:00:00.000Z",
    period_days: 30,
    channels: [
      {
        id: "keenable",
        label: "Keenable",
        configured: true,
        status: "ok",
        balance: { amount: 399.888, amount_text: "399.888", currency: "usd" },
        usage: {
          period_days: 30,
          requests: 28,
          credits: 28,
          cost_usd: 0.112,
          timezone: "UTC",
          today: { date: "2026-12-12", search: 3, fetch: 1, select: 0, extract: 0, requests: 4, credits: 4, cost_usd: 0.016 },
          daily: [{ date: "2026-12-12", search: 3, fetch: 1, select: 0, extract: 0, requests: 4, credits: 4, cost_usd: 0.016 }],
        },
        source_url: "https://api.keenable.ai/v1/billing",
        note: "Usage totals cover the whole Keenable organization, not only this key.",
      },
      {
        id: "exa",
        label: "Exa",
        configured: true,
        status: "permission_required",
        source_url: "https://admin-api.exa.ai/team-management/credits",
        error: { code: "authentication_failed", message: "Unauthorized", status: 401 },
      },
    ],
  };

  const text = formatUsageText(snapshot);
  assert.match(text, /Keenable: ok/);
  assert.match(text, /USD 399\.888/);
  assert.match(text, /28 requests \/ 28 credits/);
  assert.match(text, /today 3 searches \/ \$0\.016/);
  assert.match(text, /Exa: permission_required/);
  assert.equal(/keen_[a-z0-9_-]{20,}/i.test(text), false);
});
