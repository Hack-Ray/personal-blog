import assert from "node:assert/strict";
import { test } from "node:test";
import { describe, outcome } from "./audit.ts";

const ID = "01K7M4Y7P65BDCF8AHRTQY7ZQA";
const titles = new Map([[ID, "第一篇"]]);
const say = (method: string, path: string) => {
  const { action, target } = describe({ method, path: `/api${path}` }, titles);
  return target ? `${action}：${target}` : action;
};

test("article requests name the article, or its id once it is gone", () => {
  assert.equal(say("PUT", `/articles/${ID}/draft`), "儲存草稿：第一篇");
  assert.equal(say("DELETE", `/articles/${ID}`), "刪除文章：第一篇");
  assert.equal(say("POST", `/articles/${ID}/restore`), "復原文章：第一篇");
  assert.equal(say("POST", `/articles/${ID}/snapshots/12/restore`), "還原草稿快照：第一篇");
  assert.equal(say("POST", "/articles/GONE/purge"), "永久刪除文章：GONE");
});

test("other requests are put in words", () => {
  assert.equal(say("POST", "/articles"), "新增文章");
  assert.equal(say("PUT", "/taxa/topics/backend"), "分類改名：Topic backend");
  assert.equal(say("POST", "/taxa/tags/python/merge"), "合併分類：Tag python");
  assert.equal(say("POST", "/release-jobs"), "更新網站");
  assert.equal(say("DELETE", "/session"), "登出");
  assert.equal(say("DELETE", "/sessions"), "登出所有裝置");
});

test("a request nobody described shows as it was sent", () => {
  assert.equal(say("PATCH", "/articles"), "PATCH /api/articles");
  assert.equal(say("POST", "/../etc"), "POST /api/../etc");
});

test("an outcome says whether the change was made", () => {
  assert.deepEqual(outcome(204), { text: "成功", ok: true });
  assert.equal(outcome(401).text, "被拒絕（401）");
  assert.equal(outcome(409).text, "衝突，沒有寫入（409）");
  assert.equal(outcome(422).text, "沒有完成（422）");
  assert.equal(outcome(500).text, "CMS 發生錯誤（500）");
});
