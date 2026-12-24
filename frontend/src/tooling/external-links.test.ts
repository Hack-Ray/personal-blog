import assert from "node:assert/strict";
import { test } from "node:test";
import { brokenLinksReport, classify, externalLinks } from "./external-links.ts";
import type { DocId, SiteContent, Slug } from "../content/model.ts";
import { DEFAULT_PROFILE } from "../content/parse.ts";

const post = (slug: string, markdown: string) => ({
  state: "published" as const,
  docId: "01K7M4Y7P65BDCF8AHRTQY7ZQA" as DocId,
  slug: slug as Slug,
  title: slug,
  topic: { slug: "backend" as Slug, name: "Backend" },
  tags: [],
  publishedAt: new Date("2026-01-01T00:00:00Z"),
  markdown,
});
const site = (articles: SiteContent["articles"], profile = {}): SiteContent => ({ articles, profile: { ...DEFAULT_PROFILE, ...profile } });

test("external links are collected once each, with every page they are on", () => {
  const links = externalLinks(
    site([
      post("one", "[a](https://a.example/x?p=1&amp;q=2#part) and https://b.example and ![i](https://img.example/i.png)"),
      post("two", "[a again](https://a.example/x?p=1&q=2) [own](/posts/one/) ![up](images/x.webp) [m](mailto:me@example.com)\n\n```\nhttps://code.example\n```"),
    ]),
  );
  assert.deepEqual([...links.keys()], ["https://a.example/x?p=1&q=2", "https://b.example/", "https://img.example/i.png"]);
  assert.deepEqual([...links.get("https://a.example/x?p=1&q=2")!].map((p) => p.split("/posts/")[1]), ["one/", "two/"]);
});

test("links to the site's old address are left out, because the site turns them into its own", () => {
  const articles = [post("one", "[old](https://old.example/blog/posts/x/) [sibling](https://old.example/other/)")];
  assert.deepEqual([...externalLinks(site(articles), ["https://old.example/blog"]).keys()], ["https://old.example/other/"]);
});

test("the About page's intro, now section, links and projects are checked, and archived articles are not", () => {
  const archived = { state: "archived" as const, docId: "01K7M4Y7P65BDCF8AHRTQY7ZQB" as DocId };
  const links = externalLinks(
    site([archived], {
      intro: "[i](https://intro.example/)",
      now: { text: "[n](https://now.example/)", updatedAt: new Date(0) },
      links: [{ label: "L", url: "https://link.example/" }, { label: "M", url: "mailto:me@example.com" }],
      projects: [{ name: "P", description: "", outcome: "", tags: [], url: "https://p.example/", demo: "https://d.example/", source: "https://s.example/" }],
    }),
  );
  assert.deepEqual([...links.keys()], ["https://intro.example/", "https://now.example/", "https://link.example/", "https://p.example/", "https://d.example/", "https://s.example/"]);
});

test("only answers that mean gone or down are broken", () => {
  assert.deepEqual([200, 204, 304].map((s) => classify(s).state), ["ok", "ok", "ok"]);
  assert.deepEqual([404, 410, 500, 503].map((s) => classify(s).state), ["broken", "broken", "broken", "broken"]);
  assert.deepEqual([400, 401, 403, 405, 429, 999].map((s) => classify(s).state), ["refused", "refused", "refused", "refused", "refused", "refused"]);
});

test("the report lists each broken link with its pages, and is empty when none is broken", () => {
  const links = new Map([["https://a.example/", new Set(["https://me.example/posts/one/"])], ["https://b.example/", new Set(["https://me.example/about/"])]]);
  assert.equal(brokenLinksReport(links, new Map([["https://a.example/", classify(200)], ["https://b.example/", classify(403)]])), "");
  const report = brokenLinksReport(links, new Map([["https://a.example/", classify(404)], ["https://b.example/", classify(403)]]));
  assert.match(report, /- <https:\/\/a\.example\/>（HTTP 404）\n  - 出現在 <https:\/\/me\.example\/posts\/one\/>\n/);
  assert.doesNotMatch(report, /b\.example/);
  assert.match(report, /共檢查 2 個連結，其中 1 個/);
});

test("links in notes are checked, also when the note is only a link", () => {
  const articles = [post("one", "Text[^1][^2]\n\n[^1]: https://alone.example/\n[^2]: Note.\n\n    [later](https://later.example/)")];
  assert.deepEqual([...externalLinks(site(articles)).keys()], ["https://alone.example/", "https://later.example/"]);
});
