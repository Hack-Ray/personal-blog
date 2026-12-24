import assert from "node:assert/strict";
import { test } from "node:test";
import type { ImageUsage } from "../api.ts";
import { imageDate, isUnused, olderPlacesLabel, unusedNote } from "./images.ts";

const image: ImageUsage = { id: "a.webp", byte_size: 1, created_at: "2026-01-01T12:00:00Z", articles: [], profile: [], delete_after: null };

test("an image is unused only when neither an article nor the profile has it", () => {
  assert.equal(isUnused(image), true);
  assert.equal(isUnused({ ...image, articles: [{ doc_id: "d", title: "T", state: "pending_deletion", places: ["snapshot"] }] }), false);
  assert.equal(isUnused({ ...image, profile: ["avatar"] }), false);
});

test("a reference the current draft dropped says where it is left", () => {
  assert.equal(olderPlacesLabel(["draft", "published"]), "");
  assert.equal(olderPlacesLabel(["published"]), "只在已發布版本");
  assert.equal(olderPlacesLabel(["snapshot"]), "只在草稿快照");
  assert.equal(olderPlacesLabel(["snapshot", "published"]), "只在已發布版本與草稿快照");
});

test("an unused image says when it goes, or that the count has not started", () => {
  const after = "2026-03-05T12:00:00Z";
  assert.equal(unusedNote(after), `未使用，${imageDate.format(new Date(after))}之後自動刪除`);
  assert.equal(unusedNote(null), "未使用，下次清理時開始計算 7 天");
});
