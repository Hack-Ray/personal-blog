import type { ArticleState, ArticleSummary, Taxon } from "../api.ts";

export interface ArticleFilter {
  title: string;
  state: ArticleState | "";
  /** Slugs; empty means any. */
  topic: string;
  series: string;
}

export const NO_FILTER: ArticleFilter = { title: "", state: "", topic: "", series: "" };

export const isFiltering = (f: ArticleFilter) => f.title.trim() !== "" || f.state !== "" || f.topic !== "" || f.series !== "";

/** Every word typed must be in the title, in any case and order. */
export function filterArticles(items: ArticleSummary[], f: ArticleFilter): ArticleSummary[] {
  const words = f.title.toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((a) => {
    const title = a.title.toLowerCase();
    return (
      words.every((w) => title.includes(w)) &&
      (f.state === "" || a.state === f.state) &&
      (f.topic === "" || a.topic.slug === f.topic) &&
      (f.series === "" || a.series?.slug === f.series)
    );
  });
}

/** The distinct taxa, by name. */
export function distinctTaxa(taxa: (Taxon | null)[]): Taxon[] {
  const bySlug = new Map(taxa.filter((t) => t !== null).map((t) => [t.slug, t]));
  return [...bySlug.values()].sort((a, b) => a.name.localeCompare(b.name));
}
