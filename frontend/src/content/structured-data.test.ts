import assert from "node:assert/strict";
import { test } from "node:test";
import type { DocId, PublishedArticle, Slug } from "./model.ts";
import { blogPosting, breadcrumbList, collectionPage, jsonLd, profilePage, webSite } from "./structured-data.ts";

const taxon = (name: string) => ({ slug: name.toLowerCase() as Slug, name });
const profile = { name: "Ray", links: [] };

const base: PublishedArticle = {
  state: "published",
  docId: "01K7M4Y7P65BDCF8AHRTQY7ZQA" as DocId,
  title: "標題",
  topic: taxon("Backend"),
  tags: [],
  publishedAt: new Date("2026-01-01T00:00:00Z"),
  markdown: "正文",
};

test("a bare article gets the required fields and none of the optional ones", () => {
  const d = blogPosting(base, profile);
  assert.equal(d["@type"], "BlogPosting");
  assert.equal(d.headline, "標題");
  assert.equal(d.description, "正文");
  assert.equal(d.datePublished, "2026-01-01T00:00:00.000Z");
  assert.equal(d.dateModified, d.datePublished);
  assert.ok(d.url.endsWith(`/posts/${base.docId}/`));
  assert.equal(d.mainEntityOfPage, d.url);
  assert.equal(d.articleSection, "Backend");
  assert.equal(d.inLanguage, "zh-Hant");
  assert.equal(d.author.name, "Ray");
  assert.ok(d.author.url.endsWith("/about/"));
  assert.ok(d.image.endsWith(`/og/${base.docId}.png`), "without a cover the image is the one drawn from the title");
  assert.equal(d.wordCount, 2);
  assert.ok(!("keywords" in d));
  assert.ok(!("isPartOf" in d));
  assert.ok(!("sameAs" in d.author));
});

test("the author lists the profile's https links as sameAs, without mailto", () => {
  const links = [
    { label: "GitHub", url: "https://github.com/Hack-Ray" },
    { label: "Email", url: "mailto:me@example.com" },
    { label: "LinkedIn", url: "https://www.linkedin.com/in/example" },
  ];
  assert.deepEqual(blogPosting(base, { name: "Ray", links }).author.sameAs, [
    "https://github.com/Hack-Ray",
    "https://www.linkedin.com/in/example",
  ]);
});

test("cover, tags and updatedAt show up when the article has them", () => {
  const d = blogPosting(
    { ...base, cover: "images/a.png", tags: [taxon("Python"), taxon("API")], updatedAt: new Date("2026-02-01T00:00:00Z") },
    profile,
  );
  assert.ok(d.image?.endsWith("/images/a.png"));
  assert.deepEqual(d.keywords, ["Python", "API"]);
  assert.equal(d.dateModified, "2026-02-01T00:00:00.000Z");
});

test("an article in a series is part of it", () => {
  const { isPartOf } = blogPosting({ ...base, series: taxon("CMS") }, profile);
  assert.equal(isPartOf?.["@type"], "CreativeWorkSeries");
  assert.equal(isPartOf?.name, "CMS");
  assert.ok(isPartOf?.url.endsWith("/series/cms/"));
});

test("breadcrumbList runs from the site through the topic to the article, with absolute URLs", () => {
  const d = breadcrumbList(base, "Site");
  assert.equal(d["@type"], "BreadcrumbList");
  assert.deepEqual(
    d.itemListElement.map((i) => [i.position, i.name]),
    [[1, "Site"], [2, "Backend"], [3, "標題"]],
  );
  assert.ok(d.itemListElement[0]!.item.endsWith("/"));
  assert.ok(d.itemListElement[1]!.item.endsWith("/topics/backend/"));
  assert.equal(d.itemListElement[2]!.item, blogPosting(base, profile).url);
});

test("profilePage describes the same Person as the article author", () => {
  const links = [{ label: "GitHub", url: "https://github.com/x" }];
  const d = profilePage({ name: "Ray", links });
  assert.equal(d["@type"], "ProfilePage");
  assert.ok(d.url.endsWith("/about/"));
  assert.deepEqual(d.mainEntity, blogPosting(base, { name: "Ray", links }).author);
});

test("webSite omits an empty description", () => {
  assert.equal(webSite({ title: "T", description: "", footer: "", aliases: [] }).hasOwnProperty("description"), false);
  assert.equal(webSite({ title: "T", description: "D", footer: "", aliases: [] }).description, "D");
  assert.equal("alternateName" in webSite({ title: "T", description: "", footer: "", aliases: [] }), false);
  assert.deepEqual(webSite({ title: "T", description: "", footer: "", aliases: ["Tee", "T blog"] }).alternateName, ["Tee", "T blog"]);
});

test("jsonLd round-trips and cannot close the script element", () => {
  const d = blogPosting({ ...base, title: "</script><script>alert(1)</script>" }, profile);
  const out = jsonLd(d);
  assert.ok(!out.includes("<"));
  assert.deepEqual(JSON.parse(out), d);
});

test("a list page names its articles in the order shown", () => {
  const second = { ...base, docId: "01K7M4Y7P65BDCF8AHRTQY7ZQB" as DocId, slug: "second" as Slug, title: "第二篇" };
  const d = collectionPage("文章", "/posts/", [second, base]);
  assert.equal(d["@type"], "CollectionPage");
  assert.ok(d.url.endsWith("/posts/"));
  assert.equal(d.mainEntity.numberOfItems, 2);
  assert.deepEqual(d.mainEntity.itemListElement.map((i) => [i.position, i.name]), [[1, "第二篇"], [2, "標題"]]);
  assert.ok(d.mainEntity.itemListElement[0]!.url.endsWith("/posts/second/"));
});
