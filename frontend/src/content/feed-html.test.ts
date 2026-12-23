import assert from "node:assert/strict";
import { test } from "node:test";
import { diagramKey } from "./diagrams.ts";
import { feedHtml } from "./feed-html.ts";
import { renderMarkdown } from "./markdown.ts";

const SITE = "https://example.com/blog";
const PAGE = `${SITE}/posts/a/`;
const render = (markdown: string, ...rest: [Parameters<typeof renderMarkdown>[2]?, Parameters<typeof renderMarkdown>[3]?]) =>
  feedHtml(renderMarkdown(markdown, SITE, ...rest), PAGE);

test("code keeps its text and indentation without the site's button and colours", () => {
  assert.equal(render('```ts\nif (a < b) {\n  f("x");\n}\n```').trim(), '<pre><code>if (a &#x3C; b) {\n  f("x");\n}</code></pre>');
});

test("HTML written in code or text stays text", () => {
  assert.match(render('```html\n<a href="/x" class="y">z</a>\n```'), /&#x3C;a href="\/x" class="y">z&#x3C;\/a>/);
  assert.match(render('`<div class="code-bar">` and <b class="x">raw</b>'), /<code>&lt;div class=&quot;code-bar&quot;&gt;<\/code> and &lt;b class=&quot;x&quot;&gt;raw/);
});

test("links and images are absolute, so they work away from the site", () => {
  const html = render("[a](#part) [b](../b/) [c](/c/) [d](https://x.example/?p=1&q=2) [e](mailto:a@example.com)\n\n![圖](images/p.png)", {
    "images/p.png": { width: 1000, height: 500, widths: [480], avifWidths: [480, 1000] },
  });
  assert.match(html, /<a href="https:\/\/example\.com\/blog\/posts\/a\/#part">a<\/a>/);
  assert.match(html, /<a href="https:\/\/example\.com\/blog\/posts\/b\/">b<\/a>/);
  assert.match(html, /<a href="https:\/\/example\.com\/c\/">c<\/a>/);
  assert.match(html, /<a href="https:\/\/x\.example\/\?p=1&amp;q=2">d<\/a>/);
  assert.match(html, /<a href="mailto:a@example\.com">e<\/a>/);
  assert.match(html, /<figure><img src="https:\/\/example\.com\/blog\/images\/p\.png" alt="圖" width="1000" height="500"><figcaption>圖<\/figcaption><\/figure>/);
});

test("headings, callouts, tables and footnotes keep their content without site markup", () => {
  const html = render("## 標題\n\n> [!TIP]\n> 內容\n\n| a | b |\n| - | -: |\n| 1 | 2 |\n\n1. x\n\n文[^1]\n\n[^1]: 註");
  assert.match(html, /<h2>標題<\/h2>/);
  assert.match(html, /<p>提示<\/p>\n<p>內容<\/p>/);
  assert.match(html, /<td align="right">2<\/td>/);
  assert.match(html, /<sup><a href="https:\/\/example\.com\/blog\/posts\/a\/#fn_1">1<\/a><\/sup>/);
  assert.match(html, /<h2>註腳<\/h2>/);
  assert.doesNotMatch(html, /class=|id=|style=|<svg|<button|<div|<span|aria-/);
});

test("task lists show what is done without form fields", () => {
  assert.equal(render("- [x] a\n- [ ] b"), "<ul>\n<li>☑ a</li>\n<li>☐ b</li>\n</ul>\n");
});

test("text that looks like an attribute stays inside its quotes", () => {
  const html = render("![x href=](images/p.png) [a](https://x.example/ 'y href=')", { "images/p.png": { width: 10, height: 5 } });
  assert.match(html, /alt="x href=" width="10" height="5">/);
  assert.match(html, /<a href="https:\/\/x\.example\/" title="y href=">a<\/a>/);
});

test("a diagram becomes a link to the article", () => {
  const svg = '<svg id="m" role="img" aria-label="流程"><g><text>A</text></g></svg>';
  const html = render("前\n\n```mermaid\ngraph TD; A-->B\n```\n\n後", {}, { [diagramKey("graph TD; A-->B")]: { light: svg, dark: svg } });
  assert.equal(html, `<p>前</p>\n<p><a href="${PAGE}">流程（到網站上看圖）</a></p>\n<p>後</p>\n`);
});
