import assert from "node:assert/strict";
import { test } from "node:test";
import { relativeDay } from "./relative-day.ts";

const TAIPEI = "Asia/Taipei";
const now = new Date("2026-03-10T02:00:00Z"); // 10:00 on March 10 in Taipei

test("a date of the last week reads as days ago", () => {
  assert.equal(relativeDay(new Date("2026-03-10T01:00:00Z"), now, TAIPEI), "今天");
  assert.equal(relativeDay(new Date("2026-03-09T02:00:00Z"), now, TAIPEI), "昨天");
  assert.equal(relativeDay(new Date("2026-03-07T02:00:00Z"), now, TAIPEI), "3 天前");
  assert.equal(relativeDay(new Date("2026-03-03T02:00:00Z"), now, TAIPEI), "7 天前");
});

test("days change at midnight in the time zone, not after 24 hours", () => {
  assert.equal(relativeDay(new Date("2026-03-09T15:59:00Z"), now, TAIPEI), "昨天");
  assert.equal(relativeDay(new Date("2026-03-09T16:01:00Z"), now, TAIPEI), "今天");
});

test("an older or a future date has no relative form", () => {
  assert.equal(relativeDay(new Date("2026-03-02T02:00:00Z"), now, TAIPEI), undefined);
  assert.equal(relativeDay(new Date("2026-03-11T02:00:00Z"), now, TAIPEI), undefined);
});
