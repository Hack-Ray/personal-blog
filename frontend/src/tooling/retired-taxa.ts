import type { DocId, PublishedArticle, SiteContent, Slug } from "../content/model.ts";
import { published, seriesList } from "../content/queries.ts";

const KINDS = ["topics", "tags", "series"] as const;
type Kind = (typeof KINDS)[number];

/** The slugs an article had, or has, of each kind. */
export type ArticleTaxa = { docId: DocId } & Record<Kind, Slug[]>;

export interface RetiredPage {
  path: string;
  /** Where the articles went or, when that is unknown, a page of another kind with the same slug or the list page. */
  target: string;
  guessed: boolean;
}

export const taxaOf = (a: Pick<PublishedArticle, "docId" | "topic" | "tags" | "series">): ArticleTaxa => ({
  docId: a.docId,
  topics: [a.topic.slug],
  tags: a.tags.map((t) => t.slug),
  series: a.series ? [a.series.slug] : [],
});

/** The topic, tag and series pages the site once had and no longer does. `versions` are all article versions ever
 * released. A page's target is the slug most of its articles have gained since; among equals, the one that contains the
 * old slug. */
export function retiredPages(content: SiteContent, versions: ArticleTaxa[]): RetiredPage[] {
  const current = new Map(published(content).map((a) => [a.docId, taxaOf(a)]));
  const liveSlugs = (kind: Kind) => new Set([...current.values()].flatMap((t) => t[kind]));
  return KINDS.flatMap((kind) => {
    const live = liveSlugs(kind);
    const retired = [...new Set(versions.flatMap((v) => v[kind]))].filter((slug) => !live.has(slug)).sort();
    const list = kind === "series" && seriesList(content).length === 0 ? "/posts/" : `/${kind}/`;
    return retired.map((slug) => {
      const gained = new Map<DocId, Set<Slug>>();
      for (const v of versions.filter((v) => v[kind].includes(slug))) {
        const now = gained.get(v.docId) ?? new Set(current.get(v.docId)?.[kind]);
        for (const kept of v[kind]) now.delete(kept);
        gained.set(v.docId, now);
      }
      const votes = new Map<Slug, number>();
      for (const s of [...gained.values()].flatMap((g) => [...g])) votes.set(s, (votes.get(s) ?? 0) + 1);
      const most = Math.max(...votes.values());
      const best = [...votes.keys()].filter((s) => votes.get(s) === most);
      const similar = best.filter((s) => s.includes(slug));
      const target = best.length === 1 ? best[0] : similar.length === 1 ? similar[0] : undefined;
      const path = `/${kind}/${slug}/`;
      if (target) return { path, target: `/${kind}/${target}/`, guessed: false };
      // The author may have dropped a tag because a topic has the same name, or the other way round.
      const sameName = KINDS.find((k) => liveSlugs(k).has(slug));
      return { path, target: sameName ? `/${sameName}/${slug}/` : list, guessed: true };
    });
  });
}
