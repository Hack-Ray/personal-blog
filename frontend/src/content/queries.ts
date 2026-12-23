import type { ArticleUrls, DocId, PublicArticle, PublishedArticle, SiteContent, Slug, Taxon } from "./model.ts";

export const urlSegment = (a: ArticleUrls & { docId: DocId }): string => a.slug ?? a.docId;

/** The site path of an article, such as "/posts/X/". */
export const postPath = (a: ArticleUrls & { docId: DocId }): string => `/posts/${urlSegment(a)}/`;

export function published(content: SiteContent): PublishedArticle[] {
  return content.articles
    .filter((a): a is PublishedArticle => a.state === "published")
    .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime());
}

/** The adjacent published articles by publication date; none for an archived or unknown docId. */
export function neighbors(content: SiteContent, docId: DocId): { newer?: PublishedArticle; older?: PublishedArticle } {
  const list = published(content);
  const i = list.findIndex((a) => a.docId === docId);
  if (i < 0) return {};
  return { newer: list[i - 1], older: list[i + 1] };
}

/** The article served at /posts/<segment>/, and whether the segment is an earlier URL that redirects to it. */
export function findArticle(content: SiteContent, segment: string): { article: PublicArticle; redirect: boolean } | undefined {
  for (const article of content.articles) {
    if (urlSegment(article) === segment) return { article, redirect: false };
    if (article.redirectFrom?.includes(segment)) return { article, redirect: true };
  }
}

/** Every /posts/<segment>/ page: each article's own URL and the earlier URLs that redirect to it. */
export const postSegments = (content: SiteContent): string[] =>
  content.articles.flatMap((a) => [urlSegment(a), ...(a.redirectFrom ?? [])]);

function uniqueBySlug(taxa: Taxon[]): Taxon[] {
  return [...new Map(taxa.map((t) => [t.slug, t])).values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function topics(content: SiteContent): Taxon[] {
  return uniqueBySlug(published(content).map((a) => a.topic));
}

export function tags(content: SiteContent): Taxon[] {
  return uniqueBySlug(published(content).flatMap((a) => a.tags));
}

export function seriesList(content: SiteContent): Taxon[] {
  return uniqueBySlug(published(content).flatMap((a) => a.series ?? []));
}

export function inTopic(content: SiteContent, slug: Slug): PublishedArticle[] {
  return published(content).filter((a) => a.topic.slug === slug);
}

export function withTag(content: SiteContent, slug: Slug): PublishedArticle[] {
  return published(content).filter((a) => a.tags.some((t) => t.slug === slug));
}

/** A tag page listing one article adds nothing to the article itself, so search engines are kept off it. */
export const isThinTag = (content: SiteContent, slug: Slug): boolean => withTag(content, slug).length < 2;

/** Every topic, tag or series with its published article count, most articles first. */
export function taxonCounts(content: SiteContent, of: (a: PublishedArticle) => Taxon[]): { taxon: Taxon; count: number; latest: PublishedArticle }[] {
  const counts = new Map<Slug, { taxon: Taxon; count: number; latest: PublishedArticle }>();
  // published() is newest first, so the first article seen is the latest.
  for (const a of published(content)) {
    for (const t of of(a)) {
      const entry = counts.get(t.slug) ?? { taxon: t, count: 0, latest: a };
      entry.count++;
      counts.set(t.slug, entry);
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.taxon.name.localeCompare(b.taxon.name));
}

// One shared tag scores 1.
const RELATED_SERIES_WEIGHT = 3;
const RELATED_TOPIC_WEIGHT = 2;

/** Up to `limit` other published articles sharing the series, the topic or a tag, best match then newest first. */
export function related(content: SiteContent, docId: DocId, limit = 3): PublishedArticle[] {
  const list = published(content);
  const self = list.find((a) => a.docId === docId);
  if (!self) return [];
  const selfTags = new Set(self.tags.map((t) => t.slug));
  const score = (a: PublishedArticle) =>
    (self.series && a.series?.slug === self.series.slug ? RELATED_SERIES_WEIGHT : 0) +
    (a.topic.slug === self.topic.slug ? RELATED_TOPIC_WEIGHT : 0) +
    a.tags.filter((t) => selfTags.has(t.slug)).length;
  return list
    .filter((a) => a !== self)
    .map((a) => ({ a, s: score(a) }))
    .filter(({ s }) => s > 0)
    .sort((x, y) => y.s - x.s)
    .slice(0, limit)
    .map(({ a }) => a);
}

/** Pinned published articles, most recently pinned first. */
export function pinned(content: SiteContent): PublishedArticle[] {
  return published(content)
    .filter((a) => a.pinnedAt)
    .sort((a, b) => b.pinnedAt!.getTime() - a.pinnedAt!.getTime());
}

/** The published articles of a series in reading order, oldest first. */
export function inSeries(content: SiteContent, slug: Slug): PublishedArticle[] {
  return published(content)
    .filter((a) => a.series?.slug === slug)
    .reverse();
}

/** The series with more than one published article, the most recently continued first. */
export function readingPaths(content: SiteContent): { series: Taxon; articles: PublishedArticle[] }[] {
  const bySeries = new Map(published(content).flatMap((a) => (a.series ? [[a.series.slug, a.series] as const] : [])));
  return [...bySeries.values()].map((series) => ({ series, articles: inSeries(content, series.slug) })).filter((s) => s.articles.length > 1);
}

export const PAGE_SIZE = 10;

/** Page `n` (from 1) of published articles, newest first, and the page count (at least 1). */
export function page(content: SiteContent, n: number): { articles: PublishedArticle[]; pages: number } {
  const list = published(content);
  return { articles: list.slice((n - 1) * PAGE_SIZE, n * PAGE_SIZE), pages: Math.max(1, Math.ceil(list.length / PAGE_SIZE)) };
}

/** The page numbers to link from page `n`: the first, the last and its neighbours; "gap" stands for two or more left out. */
export function pageNumbers(n: number, pages: number): (number | "gap")[] {
  const shown = [...new Set([1, n - 1, n, n + 1, pages])].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b);
  return shown.flatMap((p, i) => {
    const skipped = p - (shown[i - 1] ?? 0) - 1;
    if (skipped === 0) return [p];
    return skipped === 1 ? [p - 1, p] : ["gap" as const, p];
  });
}

export type Archive = { year: number; months: { month: number; articles: PublishedArticle[] }[] }[];

/** Articles grouped by year, then month, in the given time zone, keeping their order. */
export function archive(articles: PublishedArticle[], timeZone: string): Archive {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "numeric" });
  const years: Archive = [];
  for (const a of articles) {
    const p = Object.fromEntries(parts.formatToParts(a.publishedAt).map((x) => [x.type, x.value]));
    const year = Number(p.year);
    const month = Number(p.month);
    if (years.at(-1)?.year !== year) years.push({ year, months: [] });
    const months = years.at(-1)!.months;
    if (months.at(-1)?.month !== month) months.push({ month, articles: [] });
    months.at(-1)!.articles.push(a);
  }
  return years;
}
