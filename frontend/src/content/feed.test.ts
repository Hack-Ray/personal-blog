import assert from "node:assert/strict";
import { test } from "node:test";
import { buildJsonFeed, buildRss, siteChannel, topicChannel, topicFeedPath } from "./feed.ts";
import type { DocId, SiteContent, Slug } from "./model.ts";
import { DEFAULT_PROFILE } from "./parse.ts";

const url = (path: string) => `https://example.com/blog${path}`;
const buildFeed = (content: SiteContent, toUrl: typeof url) => buildRss(siteChannel(content), "/feed.xml", toUrl);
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
const site = (...articles: SiteContent["articles"]): SiteContent => ({ articles, profile: DEFAULT_PROFILE });
const withSite = (title: string, description: string): SiteContent => ({
  articles: [],
  profile: { ...DEFAULT_PROFILE, site: { title, description, footer: "", aliases: [] } },
});

test("the channel title and description come from the profile's site", () => {
  const xml = buildFeed(withSite("Ray & Code", "Notes on <backend>"), url);
  assert.match(xml, /<channel>\n    <title>Ray &amp; Code<\/title>/);
  assert.match(xml, /<description>Notes on &lt;backend&gt;<\/description>/);
});

test("the channel links to its own address, as feed validators expect", () => {
  const xml = buildFeed(site(), url);
  assert.match(xml, /<rss version="2.0" xmlns:atom="http:\/\/www\.w3\.org\/2005\/Atom" xmlns:content="http:\/\/purl\.org\/rss\/1\.0\/modules\/content\/">/);
  assert.match(xml, /<atom:link href="https:\/\/example\.com\/blog\/feed\.xml" rel="self" type="application\/rss\+xml"\/>/);
});

test("an empty site description falls back to the title, since RSS requires one", () => {
  const xml = buildFeed(withSite("Ray's notes", ""), url);
  assert.match(xml, /<description>Ray&apos;s notes<\/description>/);
  assert.match(buildFeed(site(), url), /<title>Personal Blog<\/title>\n    <link>[^<]*<\/link>\n    <description>Personal Blog<\/description>/);
});

test("feed items carry absolute link, guid, RFC 822 date, summary and topic, newest first", () => {
  const xml = buildFeed(site(post(1), post(2)), url);
  assert.ok(xml.indexOf("Post 2") < xml.indexOf("Post 1"));
  assert.match(xml, /<link>https:\/\/example\.com\/blog\/posts\/01K7M4Y7P65BDCF8AHRTQY7Z02\/<\/link>/);
  assert.match(xml, /<guid isPermaLink="false">urn:ulid:01K7M4Y7P65BDCF8AHRTQY7Z02<\/guid>/);
  assert.match(xml, /<pubDate>Fri, 02 Jan 2026 00:00:00 GMT<\/pubDate>/);
  assert.match(xml, /<description>Body 2<\/description>/);
  assert.match(xml, /<category>Backend<\/category>/);
  assert.match(xml, /<lastBuildDate>Fri, 02 Jan 2026 00:00:00 GMT<\/lastBuildDate>/);
});

test("items carry the article's full text as escaped HTML", () => {
  const xml = buildFeed(site(post(1, { markdown: "# A\n\nR&D **b**\u000b [x](/y/)" })), url);
  assert.ok(xml.includes("<content:encoded>&lt;h1&gt;A&lt;/h1&gt;\n&lt;p&gt;R&amp;amp;D &lt;strong&gt;b&lt;/strong&gt; &lt;a href=&quot;https://example.com/y/&quot;&gt;x&lt;/a&gt;&lt;/p&gt;\n</content:encoded>"));
});

test("feed escapes XML in titles, topics and descriptions", () => {
  const xml = buildFeed(
    site(post(1, { title: `A & <B> "C"`, topic: { slug: "x", name: "R&D" }, markdown: "1 < 2 & 3" })),
    url,
  );
  assert.match(xml, /<title>A &amp; &lt;B&gt; &quot;C&quot;<\/title>/);
  assert.match(xml, /<category>R&amp;D<\/category>/);
  assert.match(xml, /<description>1 &lt; 2 &amp; 3<\/description>/);
});

test("feed keeps the newest 20 published articles and leaves out archived ones", () => {
  const posts = Array.from({ length: 25 }, (_, i) => post(i + 1));
  const xml = buildFeed(site({ state: "archived", docId: "X" as DocId }, ...posts), url);
  assert.equal(xml.match(/<item>/g)?.length, 20);
  assert.ok(xml.includes("Post 25"));
  assert.ok(!xml.includes("Post 5<"));
});

test("a site with nothing published yields a valid empty feed", () => {
  const xml = buildFeed(site(), url);
  assert.equal(xml.match(/<item>/g), null);
  assert.ok(!xml.includes("lastBuildDate"));
  assert.match(xml, /<link>https:\/\/example\.com\/blog\/<\/link>/);
});

test("feed GUIDs survive a change of domain and basePath", () => {
  const a = buildFeed(site(post(1)), url);
  const b = buildFeed(site(post(1)), (path) => `https://new.example${path}`);
  assert.equal(a.match(/<guid[^>]*>.*<\/guid>/)?.[0], b.match(/<guid[^>]*>.*<\/guid>/)?.[0]);
  assert.ok(b.includes("https://new.example/posts/"));
});

test("an item links to the article's slug URL and keeps its docId guid", () => {
  const xml = buildFeed(site(post(1, { slug: "hello" as Slug })), url);
  assert.match(xml, /<link>https:\/\/example\.com\/blog\/posts\/hello\/<\/link>/);
  assert.match(xml, /<guid isPermaLink="false">urn:ulid:01K7M4Y7P65BDCF8AHRTQY7Z01<\/guid>/);
});

test("a topic's feed has only its articles, its own address and the topic page as its site", () => {
  const go = { slug: "go" as Slug, name: "Go" };
  const content = site(post(1), post(2, { topic: go }), ...Array.from({ length: 21 }, (_, i) => post(i + 3)));
  const xml = buildRss(topicChannel(content, go), topicFeedPath(go), url);
  assert.deepEqual(xml.match(/<title>.*<\/title>/g), ["<title>Go | Personal Blog</title>", "<title>Post 2</title>"]);
  assert.match(xml, /<link>https:\/\/example\.com\/blog\/topics\/go\/<\/link>/);
  assert.match(xml, /<atom:link href="https:\/\/example\.com\/blog\/topics\/go\/feed\.xml" rel="self"/);
  assert.equal(topicChannel(content, { slug: "backend" as Slug, name: "Backend" }).articles.length, 20);
});

test("the JSON Feed carries the same articles, ids and text as the RSS feed", () => {
  const updatedAt = new Date("2026-02-01T00:00:00Z");
  const content = site(post(1, { tags: [{ slug: "go", name: "Go" }], updatedAt, markdown: "**b** [x](/y/)" }), post(2));
  const feed = buildJsonFeed(siteChannel(content), "/feed.json", url, "Ray");
  assert.equal(feed.version, "https://jsonfeed.org/version/1.1");
  assert.equal(feed.home_page_url, "https://example.com/blog/");
  assert.equal(feed.feed_url, "https://example.com/blog/feed.json");
  assert.ok(!("description" in feed), "the default site has no description");
  assert.deepEqual(feed.items.map((i) => i.title), ["Post 2", "Post 1"]);
  assert.deepEqual(feed.items[1], {
    id: "urn:ulid:01K7M4Y7P65BDCF8AHRTQY7Z01",
    url: "https://example.com/blog/posts/01K7M4Y7P65BDCF8AHRTQY7Z01/",
    title: "Post 1",
    summary: "b x",
    content_html: '<p><strong>b</strong> <a href="https://example.com/y/">x</a></p>\n',
    date_published: "2026-01-01T00:00:00.000Z",
    date_modified: "2026-02-01T00:00:00.000Z",
    tags: ["Backend", "Go"],
  });
  assert.ok(!("date_modified" in feed.items[0]!));
});
