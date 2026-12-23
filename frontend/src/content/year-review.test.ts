import assert from "node:assert/strict";
import { test } from "node:test";
import type { DocId, PublishedArticle, Slug } from "./model.ts";
import { DEFAULT_PROFILE } from "./parse.ts";
import { yearReviews } from "./year-review.ts";

const taxon = (name: string) => ({ slug: name.toLowerCase() as Slug, name });
const post = (docId: string, publishedAt: string, overrides: Partial<PublishedArticle> = {}): PublishedArticle => ({
  state: "published",
  docId: docId as DocId,
  title: docId,
  topic: taxon("Go"),
  tags: [],
  publishedAt: new Date(publishedAt),
  markdown: "兩字 and two",
  ...overrides,
});
const reviews = (...articles: PublishedArticle[]) =>
  yearReviews({ articles: [...articles, { state: "archived", docId: "Z" as DocId }], profile: DEFAULT_PROFILE }, "Asia/Taipei");

test("each year with articles gets a review of its own articles, newest year first", () => {
  const result = reviews(
    post("A", "2024-05-01T00:00:00Z"),
    post("B", "2026-01-02T00:00:00Z", { topic: taxon("Web"), series: taxon("Blog") }),
    post("C", "2026-03-01T00:00:00Z", { series: taxon("Blog") }),
    post("D", "2026-03-02T00:00:00Z"),
  );
  assert.deepEqual(
    result.map((r) => [r.year, r.articles.map((a) => a.docId), r.words]),
    [
      [2026, ["D", "C", "B"], 12],
      [2024, ["A"], 4],
    ],
  );
  const [latest] = result;
  assert.deepEqual(latest!.months.map((m) => [m.month, m.articles.length]), [[3, 2], [1, 1]]);
  assert.deepEqual(latest!.topics.map((t) => [t.taxon.name, t.count]), [["Go", 2], ["Web", 1]]);
  assert.deepEqual(latest!.series.map((t) => [t.taxon.name, t.count]), [["Blog", 2]]);
  assert.deepEqual(result[1]!.series, []);
});

test("an article belongs to the year it came out in the site's time zone", () => {
  assert.deepEqual(reviews(post("A", "2025-12-31T16:30:00Z")).map((r) => r.year), [2026]);
});

test("a site with nothing published has no reviews", () => {
  assert.deepEqual(reviews(), []);
});
