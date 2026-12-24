import assert from "node:assert/strict";
import { test } from "node:test";
import { loadHighlighter, renderPreview as render } from "./preview.ts";

/** The preview without the marks for scrolling, which scroll-points.test.ts covers. */
const renderPreview = (...args: Parameters<typeof render>) => render(...args).replace(/<!--at:\d+-->/g, "");

test("draft image references load from the API", () => {
  const html = renderPreview("![a](images/abc.png) ![b](https://example.com/b.png)");
  assert.match(html, /src="\/api\/images\/abc\.png"/);
  assert.match(html, /src="https:\/\/example\.com\/b\.png"/);
});

test("an image alone in its paragraph is a captioned figure, as on the site", () => {
  assert.equal(
    renderPreview("![A & B](images/a.webp)"),
    '<figure><img src="/api/images/a.webp" alt="A &amp; B"><figcaption>A &amp; B</figcaption></figure>\n',
  );
});

test("external text links get the site's marker", () => {
  assert.match(renderPreview("[x](https://example.com)"), /class="external"/);
  assert.doesNotMatch(renderPreview("[x](#top)"), /external/);
});

test("code is plain until the highlighter loads, then highlighted like the site", async () => {
  const md = "```ts\nconst x = 1;\n```";
  assert.equal(renderPreview(md), "<pre><code>const x = 1;</code></pre>\n");
  const html = renderPreview(md, await loadHighlighter());
  assert.match(html, /<pre class="shiki/);
  assert.match(html, /--shiki-dark:#/);
  assert.equal(renderPreview("```nope\n<b>\n```", await loadHighlighter()), "<pre><code>&lt;b&gt;</code></pre>\n");
});

test("an address copied from HTML, with &amp; for &, is the one the site links to", () => {
  assert.match(renderPreview("[a](https://example.com/?x=1&amp;y=2)"), /<a href="https:\/\/example\.com\/\?x=1&amp;y=2"/);
  assert.match(renderPreview("![a](https://example.com/?x=1&amp;y=2)"), /<img src="https:\/\/example\.com\/\?x=1&amp;y=2"/);
});

test("raw HTML and disallowed URLs are shown as text, as on the site", () => {
  assert.equal(renderPreview("<img src=x onerror=alert(1)>"), "<p>&lt;img src=x onerror=alert(1)&gt;</p>\n");
  assert.equal(renderPreview("a <b>x</b>"), "<p>a &lt;b&gt;x&lt;/b&gt;</p>\n");
  // Not valid HTML, but a browser would still run it.
  assert.equal(renderPreview("a <code><img src=x onerror=b=1></code>"), "<p>a &lt;code&gt;&lt;img src=x onerror=b=1&gt;&lt;/code&gt;</p>\n");
  assert.equal(renderPreview("[x](javascript:alert(1)) [y](&#106;avascript:alert(1))"), "<p>x y</p>\n");
  assert.equal(renderPreview("![alt](data:image/png;base64,AAAA)"), "<p>alt</p>\n");
});

test("footnotes and callouts render as on the site", () => {
  const html = renderPreview("> [!TIP]\n> 先讀[^1]\n\n[^1]: 來源\n");
  assert.match(html, /<div class="callout callout-tip" role="note">\n<p class="callout-title">.*提示<\/p>/);
  assert.match(html, /<a id="fnref_1" href="#fn_1"/);
  assert.match(html, /<li id="fn_1"><p>來源 <a href="#fnref_1"/);
});

test("a GitHub permalink on its own says that the site will show the code there", () => {
  const url = `https://github.com/a/b/blob/${"0".repeat(40)}/x.py#L1-L3`;
  assert.match(renderPreview(url), /<p><a href="[^"]*#L1-L3".*<\/a><\/p>\n<p class="code-title">（網站更新時/);
  assert.doesNotMatch(renderPreview(`見 ${url}`), /code-title/);
});

test("a Mermaid block is code until its diagram is rendered", () => {
  const md = "```mermaid\ngraph TD\n  A --> <b>\n```";
  assert.equal(renderPreview(md), "<pre><code>graph TD\n  A --&gt; &lt;b&gt;</code></pre>\n");
  const diagram = (source: string) => (source === "graph TD\n  A --> <b>" ? "<div>svg</div>" : undefined);
  assert.equal(renderPreview(md, undefined, diagram), "<div>svg</div>");
});

test("the preview shows a code block's title and marked lines like the site", async () => {
  const html = renderPreview('```ts title="a&b.ts" {1} showLineNumbers\nx\n```', await loadHighlighter());
  assert.match(html, /^<p class="code-title">a&amp;b\.ts<\/p><pre class="shiki [^"]*numbered"/);
  assert.match(html, /class="line marked"/);
});

test('the word that makes an image wide on the site is not shown as its title', () => {
  assert.equal(renderPreview('![圖](images/a.webp "wide")'), '<figure><img src="/api/images/a.webp" alt="圖"><figcaption>圖</figcaption></figure>\n');
});
