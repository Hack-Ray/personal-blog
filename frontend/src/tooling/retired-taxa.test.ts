import assert from "node:assert/strict";
import { test } from "node:test";
import type { DocId, PublishedArticle, SiteContent, Slug, Taxon } from "../content/model.ts";
import { DEFAULT_PROFILE } from "../content/parse.ts";
import { retiredPages, taxaOf } from "./retired-taxa.ts";

const taxon = (slug: string): Taxon => ({ slug: slug as Slug, name: slug });
const article = (docId: string, topic: string, tags: string[] = [], series?: string): PublishedArticle => ({
  state: "published",
  docId: docId as DocId,
  title: docId,
  topic: taxon(topic),
  tags: tags.map(taxon),
  ...(series && { series: taxon(series) }),
  publishedAt: new Date("2026-01-01T00:00:00Z"),
  markdown: "",
});
const site = (...articles: PublishedArticle[]): SiteContent => ({ articles, profile: DEFAULT_PROFILE });
const retired = (now: PublishedArticle[], before: PublishedArticle[]) => retiredPages(site(...now), [...before, ...now].map(taxaOf));

test("a merged topic, tag and series lead to the page their articles moved to", () => {
  assert.deepEqual(retired([article("A", "software", ["python", "web"], "cms")], [article("A", "backend", ["py", "web"], "old-cms")]), [
    { path: "/topics/backend/", target: "/topics/software/", guessed: false },
    { path: "/tags/py/", target: "/tags/python/", guessed: false },
    { path: "/series/old-cms/", target: "/series/cms/", guessed: false },
  ]);
});

test("the target is where most articles went, through every step in between", () => {
  const now = [article("A", "software"), article("B", "software"), article("C", "career")];
  const before = [article("A", "backend"), article("B", "backend"), article("C", "backend"), article("A", "middle")];
  assert.deepEqual(retired(now, before), [
    { path: "/topics/backend/", target: "/topics/software/", guessed: false },
    { path: "/topics/middle/", target: "/topics/software/", guessed: false },
  ]);
});

test("without an article to follow the target is the list page, which for series exists only with a series", () => {
  assert.deepEqual(retired([article("A", "software", ["web"])], [article("A", "software", ["web", "py"]), article("GONE", "old", [], "cms")]), [
    { path: "/topics/old/", target: "/topics/", guessed: true },
    { path: "/tags/py/", target: "/tags/", guessed: true },
    { path: "/series/cms/", target: "/posts/", guessed: true },
  ]);
});

test("of several slugs gained at once, only one that contains the old slug counts as its successor", () => {
  const now = [article("A", "career", ["back-end", "software-engineering"])];
  assert.deepEqual(retired(now, [article("A", "career", ["growing", "software"])]), [
    { path: "/tags/growing/", target: "/tags/", guessed: true },
    { path: "/tags/software/", target: "/tags/software-engineering/", guessed: false },
  ]);
});

test("a tag dropped in favour of a topic with the same slug leads to the topic", () => {
  assert.deepEqual(retired([article("A", "as400")], [article("A", "as400", ["as400"])]), [
    { path: "/tags/as400/", target: "/topics/as400/", guessed: true },
  ]);
});

test("a slug that is in use again is not retired", () => {
  assert.deepEqual(retired([article("A", "backend")], [article("B", "backend")]), []);
});
