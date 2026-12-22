import assert from "node:assert/strict";
import { test } from "node:test";
import { brokenPostLinks, hasPostLinks } from "./article-links.ts";

const SELF = "01K7M4Y7P65BDCF8AHRTQY7ZQA";
const DRAFT = "01K7M4Y7P65BDCF8AHRTQY7ZQB";
const articles = [
  { doc_id: SELF, slug: "self", state: "draft" },
  { doc_id: DRAFT, slug: "a-draft", state: "draft" },
  { doc_id: "01K7M4Y7P65BDCF8AHRTQY7ZQC", slug: "live", state: "published" },
  { doc_id: "01K7M4Y7P65BDCF8AHRTQY7ZQD", slug: "old", state: "archived" },
  { doc_id: "01K7M4Y7P65BDCF8AHRTQY7ZQE", slug: null, state: "pending_deletion" },
] as const;
const check = (...urls: string[]) => brokenPostLinks(urls.map((u) => `[x](${u})`).join("\n\n"), articles, SELF);

test("links to published articles and to the article itself are fine, by slug or id and under any base path", () => {
  assert.deepEqual(
    check("/posts/live/", "/posts/live", "/repo/posts/live/#part", "../live/?a=1", "/posts/01K7M4Y7P65BDCF8AHRTQY7ZQC/", "/posts/self/", `/posts/${SELF}/`),
    [],
  );
});

test("links to articles readers cannot open are listed once, with the reason", () => {
  assert.deepEqual(check("/posts/a-draft/", "/posts/a-draft/", "/repo/posts/old/", "/posts/01K7M4Y7P65BDCF8AHRTQY7ZQE/", "../typo/"), [
    "站內連結 /posts/a-draft/ 的文章還沒發布",
    "站內連結 /repo/posts/old/ 的文章已封存",
    "站內連結 /posts/01K7M4Y7P65BDCF8AHRTQY7ZQE/ 的文章已刪除",
    "站內連結 ../typo/ 找不到對應的文章（改過網址的文章請用新網址）",
  ]);
});

test("a full URL is checked only when it names an article by id", () => {
  assert.deepEqual(check("https://elsewhere.dev/posts/a-draft/", "https://elsewhere.dev/posts/01K7M4Y7P65BDCF8AHRTQY7ZZZ/"), []);
  assert.deepEqual(check(`https://blog.example/posts/${DRAFT}/`), [`站內連結 https://blog.example/posts/${DRAFT}/ 的文章還沒發布`]);
});

test("links in footnotes count, also when the note is only a link or continues on an indented paragraph", () => {
  const broken = (md: string) => brokenPostLinks(md, articles, SELF).length;
  assert.equal(broken("t[^1]\n\n[^1]: [a](/posts/typo/)"), 1);
  assert.equal(broken("t[^1]\n\n[^1]: 註\n\n    [a](/posts/typo/)"), 1);
  assert.equal(broken("t[^1]\n\n[^1]: [a](/posts/live)"), 0);
});

test("other pages, anchors, mail and code samples are not article links", () => {
  const others = "[a](/posts/) [b](/posts/page/2/) [c](#part) [d](mailto:a@b.c) [e](/topics/posts/) `[f](/posts/typo/)` [g](images/a.webp)";
  assert.equal(hasPostLinks(others), false);
  assert.equal(hasPostLinks("[a](/posts/typo/)"), true);
});
