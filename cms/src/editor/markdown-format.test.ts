import assert from "node:assert/strict";
import { test } from "node:test";
import { type Format, formatEdit, formatShortcut } from "./markdown-format.ts";

/** Applies a format to text whose selection is marked with "<" and ">" ("|" for a caret), and marks the new selection. */
function format(marked: string, kind: Format): string {
  const caret = marked.indexOf("|");
  const [start, end] = caret >= 0 ? [caret, caret] : [marked.indexOf("<"), marked.lastIndexOf(">") - 1];
  const markdown = caret >= 0 ? marked.slice(0, caret) + marked.slice(caret + 1) : marked.slice(0, start) + marked.slice(start + 1, end + 1) + marked.slice(end + 2);
  const { from, to, insert, select } = formatEdit(markdown, start, end, kind);
  const next = markdown.slice(0, from) + insert + markdown.slice(to);
  const [a, b] = select;
  return a === b ? `${next.slice(0, a)}|${next.slice(a)}` : `${next.slice(0, a)}<${next.slice(a, b)}>${next.slice(b)}`;
}

const cases: [string, Format, [string, string][]][] = [
  ["bold wraps the selection without its outer spaces, and takes the markers off again", "bold", [
    ["前<重點>後", "前**<重點>**後"],
    ["前< 重點 >後", "前 **<重點>** 後"],
    ["前**<重點>**後", "前<重點>後"],
    ["前<**重點**>後", "前<重點>後"],
    ["前|後", "前**|**後"],
    ["前**|**後", "前|後"],
    ["前**重點|**後", "前**重點**|後"],
    ["前|**重點**後", "前**|****重點**後"],
    ["前<  >後", "前  **|**後"],
    ["<**甲** 和 **乙**>", "**<**甲** 和 **乙**>**"],
  ]],
  ["bold leaves out the punctuation that would keep it from working", "bold", [
    ["這是<重點。>後面", "這是**<重點>**。後面"],
    ["這是<「重點」>後面", "這是「**<重點>**」後面"],
    ["這是<重點。>", "這是**<重點。>**"],
    ["這是<[文件](/a)>後面", "這是**<[文件](/a)>**後面"],
    ["這是<。>後面", "這是**<。>**後面"],
  ]],
  ["a link puts the caret on the part still missing", "link", [
    ["見<文件>。", "見[文件](|)。"],
    ["見<https://example.com/a>。", "見[|](https://example.com/a)。"],
    ["見|。", "見[|]()。"],
  ]],
  ["code is inline within a line, with a longer fence around backticks", "code", [
    ["用<npm ci>安裝", "用`<npm ci>`安裝"],
    ["用`<npm ci>`安裝", "用<npm ci>安裝"],
    ["用<`npm ci`>安裝", "用<npm ci>安裝"],
    ["|", "`|`"],
    ["用`npm|`安裝", "用`npm`|安裝"],
    ["<a `b` c>", "`` <a `b` c> ``"],
  ]],
  ["code over several lines is a block of whole lines, ready for its language", "code", [
    ["前\n\nl<et a;\nlet> b;\n\n後", "前\n\n```|\nlet a;\nlet b;\n```\n\n後"],
    ["<```\na\n```>", "````|\n```\na\n```\n````"],
  ]],
  ["a callout quotes whole lines and stays apart from the text around it", "callout", [
    ["|", "> [!NOTE]\n> |"],
    ["|\nabc", "> [!NOTE]\n> |\n\nabc"],
    ["前\n\n注|意\n\n後", "前\n\n> [!NOTE]\n> 注意|\n\n後"],
    ["前\n注|意\n後", "前\n\n> [!NOTE]\n> 注意|\n\n後"],
    ["<一\n\n二>", "> [!NOTE]\n> 一\n> \n> 二|"],
    ["<一\n>二", "> [!NOTE]\n> 一|\n\n二"],
  ]],
];

for (const [name, kind, pairs] of cases) {
  test(name, () => {
    for (const [before, after] of pairs) assert.equal(format(before, kind), after, before);
  });
}

test("Ctrl, or ⌘ on a Mac, with B, K or E is a shortcut, other keys are not", () => {
  const keys = (key: string, held = {}) => ({ key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...held });
  assert.equal(formatShortcut(keys("b", { ctrlKey: true }), false), "bold");
  assert.equal(formatShortcut(keys("K", { metaKey: true }), true), "link");
  assert.equal(formatShortcut(keys("e", { ctrlKey: true }), false), "code");
  assert.equal(formatShortcut(keys("k", { ctrlKey: true }), true), undefined);
  for (const e of [keys("b"), keys("s", { ctrlKey: true }), keys("B", { ctrlKey: true, shiftKey: true }), keys("e", { ctrlKey: true, altKey: true })]) {
    assert.equal(formatShortcut(e, false), undefined, JSON.stringify(e));
  }
});
