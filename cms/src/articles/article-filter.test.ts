import assert from "node:assert/strict";
import { test } from "node:test";
import type { ArticleSummary } from "../api.ts";
import { distinctTaxa, filterArticles, isFiltering, NO_FILTER } from "./article-filter.ts";

const taxon = (slug: string) => ({ slug, name: slug.toUpperCase() });
const article = (title: string, over: Partial<ArticleSummary> = {}): ArticleSummary => ({
  doc_id: title,
  title,
  state: "draft",
  topic: taxon("backend"),
  series: null,
  pinned: false,
  slug: null,
  first_published_at: null,
  deleted_at: null,
  purge_after: null,
  ...over,
});
const items = [
  article("用 FastAPI 寫後端", { state: "published", series: taxon("cms") }),
  article("Next.js 靜態匯出", { topic: taxon("frontend") }),
  article("FastAPI 測試筆記"),
];
const titles = (f: Partial<typeof NO_FILTER>) => filterArticles(items, { ...NO_FILTER, ...f }).map((a) => a.title);

test("no filter keeps every article in order", () => {
  assert.deepEqual(filterArticles(items, NO_FILTER), items);
  assert.equal(isFiltering(NO_FILTER), false);
  assert.equal(isFiltering({ ...NO_FILTER, title: "  " }), false);
  assert.equal(isFiltering({ ...NO_FILTER, series: "cms" }), true);
});

test("the title search ignores case and wants every word", () => {
  assert.deepEqual(titles({ title: "fastapi" }), ["用 FastAPI 寫後端", "FastAPI 測試筆記"]);
  assert.deepEqual(titles({ title: " 筆記  fastapi " }), ["FastAPI 測試筆記"]);
  assert.deepEqual(titles({ title: "沒有" }), []);
});

test("state, topic and series narrow the list together", () => {
  assert.deepEqual(titles({ state: "published" }), ["用 FastAPI 寫後端"]);
  assert.deepEqual(titles({ topic: "frontend" }), ["Next.js 靜態匯出"]);
  assert.deepEqual(titles({ series: "cms", title: "fastapi" }), ["用 FastAPI 寫後端"]);
  assert.deepEqual(titles({ series: "cms", state: "draft" }), []);
});

test("distinctTaxa lists each taxon once by name and skips articles without one", () => {
  assert.deepEqual(distinctTaxa([taxon("b"), null, taxon("a"), taxon("b")]), [taxon("a"), taxon("b")]);
});
