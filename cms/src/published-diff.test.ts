import assert from "node:assert/strict";
import { test } from "node:test";
import type { DraftContent } from "./api.ts";
import { changedFields, diffLines } from "./published-diff.ts";

const published: DraftContent = {
  title: "標題",
  topic: { slug: "backend", name: "Backend" },
  tags: [{ slug: "a", name: "A" }, { slug: "b", name: "B" }],
  markdown: "內文",
  excerpt: "摘要",
  cover: null,
  series: null,
};

/** The diff as text, one line per entry. */
const diff = (before: string[], after: string[]) =>
  diffLines(before.join("\n"), after.join("\n")).map((l) => (l.kind === "gap" ? `@${l.lines}` : { same: " ", added: "+", removed: "-" }[l.kind] + l.text));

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

test("a changed line shows as removed and added, with two lines around it", () => {
  assert.deepEqual(diff(["1", "2", "3", "x", "4", "5", "6", "7"], ["1", "2", "3", "y", "4", "5", "6", "7"]), ["@1", " 2", " 3", "-x", "+y", " 4", " 5", "@2"]);
});

test("unchanged lines between two changes stay in place", () => {
  assert.deepEqual(diff(["a", "k", "b"], ["k", "b", "c"]), ["-a", " k", " b", "+c"]);
  assert.deepEqual(diff(["a", "a"], ["a", "a", "a"]), [" a", " a", "+a"]);
  assert.deepEqual(diff(["a"], ["a"]), ["@1"]);
});

test("texts too long to compare line by line show as replaced", () => {
  const long = (mark: string) => Array.from({ length: 2100 }, (_, i) => `${mark}${i}`);
  const lines = diffLines(long("a").join("\n"), long("b").join("\n"));
  assert.deepEqual([lines.length, lines[0]!.kind, lines.at(-1)!.kind], [4200, "removed", "added"]);
});
