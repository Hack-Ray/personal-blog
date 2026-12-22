import assert from "node:assert/strict";
import { test } from "node:test";
import { buildLlmsTxt } from "./llms.ts";
import type { DocId, SiteContent, Slug } from "./model.ts";
import { DEFAULT_PROFILE } from "./parse.ts";

const url = (path: string) => `https://example.com/blog${path}`;
const post = (n: number, overrides: Record<string, unknown> = {}) => ({
  state: "published" as const,
  docId: `01K7M4Y7P65BDCF8AHRTQY7Z${String(n).padStart(2, "0")}` as DocId,
  title: `Post ${n}`,
  topic: { slug: "backend" as Slug, name: "Backend" },
  tags: [],
  publishedAt: new Date(Date.UTC(2026, 0, n)),
  markdown: `Body ${n}`,
  ...overrides,
});
const site = (articles: SiteContent["articles"], description = "Notes\non backend"): SiteContent => ({
  articles,
  profile: { ...DEFAULT_PROFILE, site: { title: "Ray's notes", description, footer: "", aliases: [] } },
});

test("the file opens with the site's title and description, then lists articles newest first", () => {
  const text = buildLlmsTxt(site([post(1), post(2, { slug: "second-post" })]), url);
  assert.ok(
    text.startsWith(
      [
        "# Ray's notes",
        "",
        "> Notes on backend",
        "",
        "## 文章",
        "",
        "- [Post 2](https://example.com/blog/posts/second-post/): Body 2",
        "- [Post 1](https://example.com/blog/posts/01K7M4Y7P65BDCF8AHRTQY7Z01/): Body 1",
        "",
        "## 網站",
      ].join("\n"),
    ),
    text,
  );
});

test("the series page is listed only when an article belongs to a series", () => {
  const series = { slug: "cms", name: "CMS" };
  assert.match(buildLlmsTxt(site([post(1, { series })]), url), /^- \[系列\]\(https:\/\/example\.com\/blog\/series\/\)$/m);
  assert.doesNotMatch(buildLlmsTxt(site([post(1)]), url), /系列/);
});

test("brackets in a title and line breaks in an excerpt keep each article a single link line", () => {
  const text = buildLlmsTxt(site([post(1, { title: "Arrays [part 1]", excerpt: "One\ntwo" })]), url);
  assert.match(text, /^- \[Arrays \\\[part 1\\\]\]\(https:\/\/example\.com\/blog\/posts\/01K7M4Y7P65BDCF8AHRTQY7Z01\/\): One two$/m);
});

test("a site without articles or description leaves those parts out", () => {
  const text = buildLlmsTxt(site([], ""), url);
  assert.ok(text.startsWith("# Ray's notes\n\n## 網站\n"), text);
});
