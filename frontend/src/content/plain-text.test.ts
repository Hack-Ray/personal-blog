import assert from "node:assert/strict";
import { test } from "node:test";
import { plainText } from "./plain-text.ts";

const cases = (rows: [markdown: string, text: string][]) => {
  for (const [markdown, text] of rows) assert.equal(plainText(markdown), text, markdown);
};

test("inline code keeps every character, so a name in it can be found and read", () => {
  cases([
    ["設定 `SITE_DATA_DIR` 與 `__init__`", "設定 SITE_DATA_DIR 與 __init__"],
    ["`Promise<T>`、`5 * 3`、`a -> b`、`~/.ssh`", "Promise<T>、5 * 3、a -> b、~/.ssh"],
    ["用 ``a`b`` 與 [`x_y`](https://example.com/)", "用 a`b 與 x_y"],
    ["圍欄用 `~~~` 開頭，也用 `~~~` 結尾", "圍欄用 ~~~ 開頭，也用 ~~~ 結尾"],
    ["`[^1]` 與 `![圖](a.png)`", "[^1] 與 ![圖](a.png)"],
  ]);
});

test("characters that are not emphasis stay", () => {
  cases([
    ["上線了~~~\n\n過程很長。\n\n再見~~~ 掰", "上線了 過程很長。 再見 掰"],
    ["呼叫 my_function", "呼叫 my_function"],
    ["約 1~3 天", "約 1~3 天"],
    ["5 * 3，瀏覽器 -> 伺服器", "5 * 3，瀏覽器 -> 伺服器"],
  ]);
});

test("Markdown syntax is left out", () => {
  cases([
    ["**粗** *斜* __粗__ _斜_ ***都有*** ~~刪~~ ~刪~", "粗 斜 粗 斜 都有 刪 刪"],
    ["~~多行\n刪除~~ ~~a~b~~\n\n* * *\n\n後", "多行 刪除 a~b 後"],
    ["> ## 標題\n> 引言\n>\n> > 內層", "標題 引言 內層"],
    ["- > 項目裡的引言\n1. > 第二個", "項目裡的引言 第二個"],
    ["> ~~~js\n> code\n> ~~~\n\n- ~~~\n  code\n  ~~~\n\n~~~\n~~~\n\n~~~~\n~~~\ncode\n~~~~\n\n後", "後"],
    ["- 一\n* 二\n1. 三", "一 二 三"],
    ["前\n\n```ts\nconst a_b = 1;\n```\n\n~~~\n波浪線的程式碼\n~~~\n\n後", "前 後"],
    ["前\n\n````md\n```\n內層\n```\n````\n\n後", "前 後"],
  ]);
});
