import assert from "node:assert/strict";
import { test } from "node:test";
import { isOutdated } from "./outdated.ts";

const publishedAt = new Date("2026-10-01T01:00:00Z");

test("an article is outdated two years after it was published", () => {
  assert.equal(isOutdated({ publishedAt }, new Date("2028-10-01T00:59:59Z")), false);
  assert.equal(isOutdated({ publishedAt }, new Date("2028-10-01T01:00:00Z")), true);
});

test("an update starts the two years again", () => {
  const updatedAt = new Date("2028-03-01T00:00:00Z");
  assert.equal(isOutdated({ publishedAt, updatedAt }, new Date("2030-02-28T00:00:00Z")), false);
  assert.equal(isOutdated({ publishedAt, updatedAt }, new Date("2030-03-01T00:00:00Z")), true);
});
