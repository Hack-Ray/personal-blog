import assert from "node:assert/strict";
import { test } from "node:test";
import type { Draft, DraftContent } from "../api.ts";
import { copyOf } from "./article-copy.ts";

test("a copy takes the content with a marked title and nothing that identifies the original", () => {
  const content: DraftContent = {
    title: "原文",
    topic: { slug: "backend", name: "Backend" },
    tags: [{ slug: "go", name: "Go" }],
    markdown: "![圖](images/a.webp)",
    excerpt: "摘要",
    cover: "a.webp",
    series: { slug: "s", name: "S" },
  };
  const draft: Draft = { ...content, doc_id: "01K7M4Y7P65BDCF8AHRTQY7ZQF", slug: "original", state: "published", revision: 7, updated_at: "2026-01-01T00:00:00Z" };
  assert.deepEqual(copyOf(draft), { ...content, title: "原文（複本）" });
});
