import assert from "node:assert/strict";
import { test } from "node:test";
import { EMPTY_METADATA, type DraftContent } from "../api.ts";
import { TEMPLATES, templateMarkdown } from "../articles/article-templates.ts";
import { prePublishWarnings, urlProblems } from "./publish-checks.ts";

const content = (overrides: Partial<DraftContent> = {}): DraftContent => ({
  title: "Title",
  topic: { slug: "backend", name: "Backend" },
  tags: [{ slug: "go", name: "Go" }],
  markdown: "![圖](images/a.webp) [link](https://example.com)",
  ...EMPTY_METADATA,
  excerpt: "摘要",
  ...overrides,
});

test("a tidy article has no warnings", () => {
  assert.deepEqual(prePublishWarnings(content()), []);
});

test("warns about missing tags, alt text, long titles, http links, TODOs and a stale cover", () => {
  const warnings = prePublishWarnings(
    content({
      tags: [],
      title: "字".repeat(61),
      markdown: "![](images/a.webp) ![ ](images/b.webp) [x](http://example.com) <b>x</b> TODO: finish",
      cover: "gone.webp",
    }),
  );
  assert.deepEqual(warnings, [
    "沒有任何 Tag",
    "2 張圖片沒有替代文字（![這裡](…)），圖片也就沒有圖說",
    "標題超過 60 字，分享預覽可能被截斷",
    "1 個連結使用不安全的 http://",
    "這篇文章含有原始 HTML，發布後會顯示成純文字",
    "內文還有 TODO",
    "封面圖已不在文章中，發布會失敗",
  ]);
});

test("warns about an empty or a long excerpt", () => {
  const empty = ["沒有摘要，列表、搜尋結果與分享預覽會用文章開頭"];
  assert.deepEqual(prePublishWarnings(content({ excerpt: "" })), empty);
  assert.deepEqual(prePublishWarnings(content({ excerpt: "  \n" })), empty);
  assert.deepEqual(prePublishWarnings(content({ excerpt: "字".repeat(120) })), []);
  assert.deepEqual(prePublishWarnings(content({ excerpt: "字".repeat(121) })), ["摘要超過 120 字，搜尋結果與分享預覽可能被截斷"]);
});

test("warns about a long article without subheadings", () => {
  const warning = ["超過 500 字但沒有任何小標題（## 標題）"];
  const long = "字".repeat(501);
  assert.deepEqual(prePublishWarnings(content({ markdown: long })), warning);
  assert.deepEqual(prePublishWarnings(content({ markdown: `# 大標題\n\n${long}\n\n\`\`\`md\n## 程式碼裡的\n\`\`\`` })), warning);
  assert.deepEqual(prePublishWarnings(content({ markdown: `## 小節\n\n${long}` })), []);
  assert.deepEqual(prePublishWarnings(content({ markdown: `### 小節\n\n${long}` })), []);
  assert.deepEqual(prePublishWarnings(content({ markdown: "字".repeat(500) })), []);
});

test("an untouched template only warns about its hints", () => {
  assert.deepEqual(prePublishWarnings(content({ markdown: "## 目標\n\n（這篇要解決什麼問題？讀完能做到什麼？）\n\n正文" })), ["內文還有 1 行範本的提示文字"]);
  for (const { id } of TEMPLATES.filter((t) => t.sections.length > 0)) {
    const markdown = templateMarkdown(id);
    const warnings = prePublishWarnings(content({ markdown }));
    assert.equal(warnings.length, 1, id);
    assert.match(warnings[0]!, /^內文還有 \d+ 行範本的提示文字$/);
    assert.deepEqual(urlProblems(markdown), []);
  }
});

test("a 60-character title and TODO inside a word are fine", () => {
  assert.deepEqual(prePublishWarnings(content({ title: "字".repeat(60), markdown: "TODOS ![a](images/a.webp)" })), []);
});

test("HTML inside code is not raw HTML", () => {
  assert.deepEqual(prePublishWarnings(content({ markdown: "`<b>` and\n\n```html\n<div></div>\n```\n" })), []);
});

test("URLs the site would reject are listed", () => {
  assert.deepEqual(urlProblems("[a](javascript:alert(1)) ![b](http://x.dev/b.png) [ok](https://x.dev)"), [
    "不允許的網址：javascript:alert(1)",
    "不允許的網址：http://x.dev/b.png",
  ]);
});

test("the article's own syntax is not raw HTML, and a note is checked like the text", () => {
  assert.deepEqual(prePublishWarnings(content({ markdown: "Press <kbd>Ctrl</kbd>[^1]\n\n[^1]: See [here](https://example.com)." })), []);
  assert.deepEqual(prePublishWarnings(content({ markdown: "Text[^1]\n\n[^1]: ![](images/a.webp)" })), ["1 張圖片沒有替代文字（![這裡](…)），圖片也就沒有圖說"]);
});
