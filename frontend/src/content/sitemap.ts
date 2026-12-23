import type { PublishedArticle, SiteContent } from "./model.ts";
import { TIME_ZONE } from "../site.ts";
import { inSeries, inTopic, isThinTag, page, postPath, published, seriesList, tags, topics, withTag } from "./queries.ts";
import { yearReviewPath, yearReviews } from "./year-review.ts";

interface SitemapEntry {
  path: string;
  lastModified?: Date;
}

const changed = (a: PublishedArticle): Date => a.updatedAt ?? a.publishedAt;

/** When a page that lists these articles last changed: the latest publication or update among them. */
const lastChange = (articles: PublishedArticle[]): Date | undefined =>
  articles.map(changed).reduce<Date | undefined>((latest, d) => (latest && latest >= d ? latest : d), undefined);

/** Every indexable page. Archived articles and tags with a single article are noindex, so they are left out. */
export function sitemapEntries(content: SiteContent): SitemapEntry[] {
  const posts = published(content);
  const series = seriesList(content);
  const latest = lastChange(posts);
  return [
    { path: "/", lastModified: latest },
    { path: "/posts/", lastModified: latest },
    // A new article moves the others along, so every page of the list changes with it.
    ...Array.from({ length: page(content, 1).pages - 1 }, (_, i) => ({ path: `/posts/page/${i + 2}/`, lastModified: latest })),
    { path: "/archive/", lastModified: latest },
    ...yearReviews(content, TIME_ZONE).map((r) => ({ path: yearReviewPath(r.year), lastModified: lastChange(r.articles) })),
    { path: "/about/" },
    { path: "/topics/", lastModified: latest },
    { path: "/tags/", lastModified: lastChange(posts.filter((a) => a.tags.length > 0)) },
    ...(series.length > 0 ? [{ path: "/series/", lastModified: lastChange(posts.filter((a) => a.series)) }] : []),
    ...posts.map((a) => ({ path: postPath(a), lastModified: changed(a) })),
    ...topics(content).map((t) => ({ path: `/topics/${t.slug}/`, lastModified: lastChange(inTopic(content, t.slug)) })),
    ...tags(content)
      .filter((t) => !isThinTag(content, t.slug))
      .map((t) => ({ path: `/tags/${t.slug}/`, lastModified: lastChange(withTag(content, t.slug)) })),
    ...series.map((t) => ({ path: `/series/${t.slug}/`, lastModified: lastChange(inSeries(content, t.slug)) })),
  ];
}
