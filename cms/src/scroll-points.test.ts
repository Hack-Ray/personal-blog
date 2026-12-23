import assert from "node:assert/strict";
import { test } from "node:test";
import { renderPreview } from "./preview.ts";
import { follow, scrollPoints } from "./scroll-points.ts";

test("the preview follows between the tops of the blocks, and both panes reach their ends together", () => {
  const points = scrollPoints([[10, 20], [110, 520], [400, 600]], [300, 900]);
  assert.deepEqual(points, [[0, 0], [10, 20], [110, 520], [300, 900]]);
  assert.deepEqual([0, 10, 60, 110, 205, 300, 301].map((y) => follow(points, y)), [0, 20, 270, 520, 710, 900, 900]);
});

test("blocks on the same line or out of order are left out, so a scroll never goes backwards", () => {
  assert.deepEqual(scrollPoints([[0, 0], [10, 30], [10, 40], [20, 30], [30, 50]], [100, 100]), [[0, 0], [10, 30], [30, 50], [100, 100]]);
});

test("a pane that has nothing to scroll stays at the top", () => {
  assert.equal(follow(scrollPoints([[10, 20]], [300, 0]), 150), 0);
  assert.equal(follow(scrollPoints([[10, 20]], [0, 0]), 0), 0);
});

test("each block of the preview says where its Markdown starts", () => {
  const markdown = "## 標題\n\n\n第一段[^1]\n第二行\n\n[^1]: 註腳\n\n- 一\n- 二\n\n```js\n\n\ta\n```\n> 引用\n\n<b>\n\n最後";
  const marks = [...renderPreview(markdown).matchAll(/<!--at:(\d+)-->/g)].map(([, at]) => Number(at));
  assert.deepEqual(marks, ["## 標題", "第一段", "- 一", "```js", "> 引用", "<b>", "最後"].map((s) => markdown.indexOf(s)));
});

test("an article cannot forge a mark", () => {
  assert.equal(renderPreview("字 <!--at:5-->").match(/<!--/g)?.length, 1);
});
