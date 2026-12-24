import assert from "node:assert/strict";
import { test } from "node:test";
import { TEMPLATES, leftoverHints, templateMarkdown } from "./article-templates.ts";

test("the first template is blank, and the others have a heading and one hint per section", () => {
  const [blank, ...others] = TEMPLATES.map((t) => ({ label: t.label, markdown: templateMarkdown(t.id) }));
  assert.deepEqual(blank, { label: "空白", markdown: "" });
  assert.deepEqual(others.map((t) => t.label), ["教學", "踩坑紀錄", "讀書筆記"]);
  for (const { label, markdown } of others) {
    assert.match(markdown, /^(## .+\n\n（.+）\n\n?)+$/, label);
    assert.equal(leftoverHints(markdown), markdown.match(/^## /gm)?.length, label);
  }
});

test("only whole lines count as leftover hints", () => {
  const [, hint] = /\n(（.+）)\n/.exec(templateMarkdown("tutorial"))!;
  assert.equal(leftoverHints(`${hint}\r\n\n  ${hint}  `), 2);
  assert.equal(leftoverHints(`我的開頭${hint}`), 0);
  assert.equal(leftoverHints("（自己寫的括號）"), 0);
});
