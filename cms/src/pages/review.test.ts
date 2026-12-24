import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { bounds, change, isCurrent, periodLabel, periodOf, shift } from "./review.ts";

const zone = process.env.TZ;
beforeEach(() => void (process.env.TZ = "Asia/Taipei"));
afterEach(() => {
  if (zone === undefined) delete process.env.TZ;
  else process.env.TZ = zone;
});

test("a period starts and ends at midnight where the author is", () => {
  const december = periodOf("month", new Date("2026-11-30T16:00:00Z"));
  assert.equal(periodLabel(december), "2026 年 12 月");
  assert.deepEqual(bounds(december), ["2026-12-01T00:00:00+08:00", "2027-01-01T00:00:00+08:00"]);
});

test("each end has its own offset where the clocks change", () => {
  process.env.TZ = "America/New_York";
  assert.deepEqual(bounds({ span: "month", year: 2026, month: 2 }), ["2026-03-01T00:00:00-05:00", "2026-04-01T00:00:00-04:00"]);
  process.env.TZ = "Asia/Kolkata";
  assert.equal(bounds({ span: "month", year: 2026, month: 0 })[0], "2026-01-01T00:00:00+05:30");
});

test("quarters start in January, April, July and October, and step across years", () => {
  const q4 = periodOf("quarter", new Date("2026-12-23T00:00:00Z"));
  assert.equal(periodLabel(q4), "2026 年第 4 季（10–12 月）");
  assert.equal(periodLabel(shift(q4, 1)), "2027 年第 1 季（1–3 月）");
  assert.deepEqual(shift(shift(q4, 1), -1), q4);
  assert.equal(periodLabel(shift({ span: "month", year: 2026, month: 0 }, -1)), "2025 年 12 月");
});

test("only the period that has not ended is current", () => {
  const now = new Date("2026-12-31T15:59:00Z");
  assert.equal(isCurrent(periodOf("month", now), now), true);
  assert.equal(isCurrent(shift(periodOf("month", now), -1), now), false);
});

test("a change is put in words", () => {
  assert.equal(change(5, 2), "比上一期多 3");
  assert.equal(change(0, 1200), "比上一期少 1,200");
  assert.equal(change(4, 4), "和上一期相同");
});
