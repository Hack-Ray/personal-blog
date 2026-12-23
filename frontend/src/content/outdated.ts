import type { PublishedArticle } from "./model.ts";

export const OUTDATED_YEARS = 2;

/** Whether the article was last published or updated at least OUTDATED_YEARS years before `now`. */
export function isOutdated(a: Pick<PublishedArticle, "publishedAt" | "updatedAt">, now: Date): boolean {
  const limit = new Date(a.updatedAt ?? a.publishedAt);
  limit.setUTCFullYear(limit.getUTCFullYear() + OUTDATED_YEARS);
  return limit <= now;
}
