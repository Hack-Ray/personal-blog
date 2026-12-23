import assert from "node:assert/strict";
import { test } from "node:test";
import { feedbackUrl } from "./feedback.ts";

test("the report link opens an issue that names the article and links to it", () => {
  const url = new URL(feedbackUrl("example/blog", "https://example.com/posts/a/", "A & B #1"));
  assert.equal(url.origin + url.pathname, "https://github.com/example/blog/issues/new");
  assert.equal(url.searchParams.get("title"), "文章勘誤：A & B #1");
  assert.match(url.searchParams.get("body")!, /https:\/\/example\.com\/posts\/a\/\n/);
});
