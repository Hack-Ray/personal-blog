import assert from "node:assert/strict";
import { test } from "node:test";
import { changedUrls, indexNowRequest } from "./index-now.ts";

const sitemap = (pages: Record<string, string>) =>
  `<?xml version="1.0"?>\n<urlset>\n${Object.entries(pages)
    .map(([path, date]) => `<url>\n<loc>https://example.com${path}</loc>\n${date && `<lastmod>${date}</lastmod>\n`}</url>`)
    .join("\n")}\n</urlset>`;

test("new, updated and removed pages are the changed ones", () => {
  const before = sitemap({ "/": "2026-01-01", "/about/": "", "/posts/a/": "2026-01-01", "/posts/gone/": "2026-01-01" });
  const after = sitemap({ "/": "2026-02-01", "/about/": "", "/posts/a/": "2026-01-01", "/posts/new/": "2026-02-01" });
  assert.deepEqual(changedUrls(before, after), ["https://example.com/", "https://example.com/posts/new/", "https://example.com/posts/gone/"]);
});

test("a site that was not live yet submits every page, and an unchanged one nothing", () => {
  const pages = sitemap({ "/": "2026-01-01", "/about/": "" });
  assert.deepEqual(changedUrls("", pages), ["https://example.com/", "https://example.com/about/"]);
  assert.deepEqual(changedUrls(pages, pages), []);
});

test("the request names the host and a key file under the site's own path", () => {
  const request = indexNowRequest("https://example.com/blog/", ["https://example.com/blog/posts/a/"]);
  assert.equal(request.host, "example.com");
  assert.match(request.key, /^[0-9a-f]{32}$/);
  assert.equal(request.keyLocation, `https://example.com/blog/${request.key}.txt`);
  assert.deepEqual(request.urlList, ["https://example.com/blog/posts/a/"]);
  assert.notEqual(indexNowRequest("https://other.example/", []).key, request.key);
});

test("a request stays small enough to pass through an environment variable", () => {
  const urls = Array.from({ length: 5000 }, (_, i) => `https://example.com/posts/${"a".repeat(80)}${i}/`);
  assert.ok(JSON.stringify(indexNowRequest("https://example.com/", urls)).length < 128 * 1024);
});
