import assert from "node:assert/strict";
import { test } from "node:test";
import { readingMinutes, wordCount } from "./reading.ts";

test("pure CJK counts 400 characters per minute, rounded up", () => {
  assert.equal(readingMinutes("字".repeat(400)), 1);
  assert.equal(readingMinutes("字".repeat(401)), 2);
  assert.equal(readingMinutes("字".repeat(1200)), 3);
});

test("pure English counts 200 words per minute", () => {
  assert.equal(readingMinutes("word ".repeat(200)), 1);
  assert.equal(readingMinutes("word ".repeat(201)), 2);
});

test("mixed text adds both rates", () => {
  assert.equal(readingMinutes(`${"字".repeat(400)} ${"word ".repeat(200)}`), 2);
  assert.equal(readingMinutes(`${"字".repeat(200)} ${"word ".repeat(100)}`), 1);
});

test("code blocks and images are not read; empty text still takes a minute", () => {
  assert.equal(readingMinutes("```py\n" + "x ".repeat(5000) + "\n```\n\n![圖](images/a.png)"), 1);
  assert.equal(readingMinutes(""), 1);
});

test("compatibility ideographs count as CJK, icons in the private use area do not", () => {
  assert.equal(readingMinutes("\uF900".repeat(401)), 2);
  assert.equal(readingMinutes("\uE000 ".repeat(401)), 1);
});

test("the word count adds CJK characters and other words, without punctuation, code or images", () => {
  assert.equal(wordCount("用 Next.js 寫部落格，很快。"), 8);
  assert.equal(wordCount("# 標題\n\n```ts\nconst a = 1;\n```\n\n![圖](images/a.png)"), 2);
  assert.equal(wordCount(""), 0);
});
