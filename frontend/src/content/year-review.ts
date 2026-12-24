import type { PublishedArticle, SiteContent, Taxon } from "./model.ts";
import { type Archive, archive, published, taxonCounts } from "./queries.ts";
import { wordCount } from "./reading.ts";

export interface YearReview {
  year: number;
  /** Newest first. */
  articles: PublishedArticle[];
  months: Archive[number]["months"];
  /** Of all the articles, as they read now; counted when read, as only the review's own page needs it. */
  words: number;
  /** Most articles first. */
  topics: { taxon: Taxon; count: number }[];
  series: { taxon: Taxon; count: number }[];
}

export const yearReviewPath = (year: number): string => `/archive/${year}/`;

/** One review for each year with a published article, newest first. */
export function yearReviews(content: SiteContent, timeZone: string): YearReview[] {
  return archive(published(content), timeZone).map(({ year, months }) => {
    const articles = months.flatMap((m) => m.articles);
    const ofYear = { ...content, articles };
    return {
      year,
      articles,
      months,
      get words() {
        return articles.reduce((n, a) => n + wordCount(a.markdown), 0);
      },
      topics: taxonCounts(ofYear, (a) => [a.topic]),
      series: taxonCounts(ofYear, (a) => (a.series ? [a.series] : [])),
    };
  });
}
