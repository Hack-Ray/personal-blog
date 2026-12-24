import assert from "node:assert/strict";
import { test } from "node:test";
import type { DraftContent } from "../api.ts";
import { changedFields } from "./published-diff.ts";

const published: DraftContent = {
  title: "標題",
  topic: { slug: "backend", name: "Backend" },
  tags: [{ slug: "a", name: "A" }, { slug: "b", name: "B" }],
  markdown: "內文",
  excerpt: "摘要",
  cover: null,
  series: null,
};

test("a draft that would change nothing on the site has no changed fields", () => {
  const same = { ...published, tags: published.tags.toReversed(), topic: { slug: "backend", name: "後端" }, excerpt: "摘要 " };
  assert.deepEqual(changedFields(published, same), []);
});

test("every field that differs is named", () => {
  const draft: DraftContent = {
    title: "新標題",
    topic: { slug: "web", name: "Web" },
    tags: [],
    markdown: "新內文",
    excerpt: "",
    cover: "x.webp",
    series: { slug: "s", name: "S" },
  };
  assert.deepEqual(changedFields(published, draft), ["標題", "Topic", "Tags", "系列", "封面圖", "摘要", "內文"]);
  assert.deepEqual(changedFields({ ...published, series: draft.series }, published), ["系列"]);
});
