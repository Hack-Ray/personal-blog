import assert from "node:assert/strict";
import { test } from "node:test";
import { emptyAltCount, imageInsertionPoint, nextEmptyAlt } from "./image-alt.ts";

const IMAGE = "![](images/a.webp)";

/** The article after typing "X" where nextEmptyAlt points. */
function typed(markdown: string, caret = 0): string | undefined {
  const at = nextEmptyAlt(markdown, caret);
  return at === undefined ? undefined : `${markdown.slice(0, at)}X${markdown.slice(at)}`;
}

test("counts the images without alternative text", () => {
  assert.equal(emptyAltCount("沒有圖片"), 0);
  assert.equal(emptyAltCount(`![說明](images/a.webp) ${IMAGE}\n\n- ![ ](images/b.webp)\n\n\`${IMAGE}\``), 2);
});

test("goes to each empty alt in turn and starts over after the last", () => {
  const markdown = `前言 ${IMAGE}\n\n![說明](images/a.webp)\n\n- 項目 ${IMAGE}`;
  const first = markdown.indexOf(IMAGE) + 2;
  const second = markdown.lastIndexOf(IMAGE) + 2;
  assert.deepEqual([0, first, second].map((caret) => nextEmptyAlt(markdown, caret)), [first, second, first]);
  assert.equal(nextEmptyAlt("![說明](images/a.webp)", 0), undefined);
});

test("skips Markdown samples that hold the same text as the image", () => {
  for (const sample of [`\`${IMAGE}\` `, `\\${IMAGE} `, `<!-- ${IMAGE} -->\n\n`, `- 語法\n\n  \`\`\`md\n  ${IMAGE}\n  \`\`\`\n\n  `]) {
    assert.equal(typed(sample + IMAGE), `${sample}![X](images/a.webp)`);
  }
});

test("finds images in quotes, tables, links and references", () => {
  for (const [before, after] of [
    ["> ![](a.webp)", "> ![X](a.webp)"],
    ["|a|\n|-|\n|![](a.webp)|", "|a|\n|-|\n|![X](a.webp)|"],
    ["[![](a.webp)](https://x.dev)", "[![X](a.webp)](https://x.dev)"],
    ["![][a]\n\n[a]: a.webp", "![X][a]\n\n[a]: a.webp"],
  ] as const) {
    assert.equal(typed(before), after);
  }
});

test("a new image goes at the caret, or after the images when the caret is inside one", () => {
  const two = `文\n\n${IMAGE}\n${IMAGE}\n\n字`;
  const start = two.indexOf(IMAGE);
  const end = two.lastIndexOf(IMAGE) + IMAGE.length;
  assert.equal(imageInsertionPoint(two, 1), 1);
  assert.equal(imageInsertionPoint(two, start), start);
  assert.equal(imageInsertionPoint(two, start + 2), end);
  assert.equal(imageInsertionPoint(two, start + IMAGE.length), start + IMAGE.length);
  assert.equal(imageInsertionPoint(two, end - 1), end);
  assert.equal(imageInsertionPoint(two, end), end);
});
