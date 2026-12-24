import assert from "node:assert/strict";
import { test } from "node:test";
import type { ArticleState } from "../api.ts";
import { writingReminder } from "./writing-reminder.ts";

const now = Date.parse("2027-03-01T12:00:00Z");
const article = (state: ArticleState, daysAgo?: number) => ({
  state,
  first_published_at: daysAgo === undefined ? null : new Date(now - daysAgo * 24 * 60 * 60 * 1000).toISOString(),
});

test("no reminder without a published article or while the newest is under 30 days old", () => {
  assert.equal(writingReminder([], now), "");
  assert.equal(writingReminder([article("draft")], now), "");
  assert.equal(writingReminder([article("published", 90), article("published", 29.9), article("draft")], now), "");
});

test("counts whole days since the newest first publication, and the drafts when there are any", () => {
  assert.equal(writingReminder([article("published", 30), article("published", 90)], now), "距離上次發布新文章已 30 天。");
  assert.equal(writingReminder([article("archived", 45.5), article("draft"), article("draft")], now), "距離上次發布新文章已 45 天，還有 2 篇草稿等著完成。");
});
