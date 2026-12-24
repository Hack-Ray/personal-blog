import type { ArticleSummary } from "../api.ts";

const REMIND_AFTER_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

/** A nudge once the newest article is REMIND_AFTER_DAYS old, or "" before that and while nothing is published. `now` is Date.now(). */
export function writingReminder(articles: Pick<ArticleSummary, "state" | "first_published_at">[], now: number): string {
  const published = articles.flatMap((a) => (a.first_published_at ? [Date.parse(a.first_published_at)] : []));
  if (published.length === 0) return "";
  const days = Math.floor((now - Math.max(...published)) / DAY_MS);
  if (days < REMIND_AFTER_DAYS) return "";
  const drafts = articles.filter((a) => a.state === "draft").length;
  return `距離上次發布新文章已 ${days} 天${drafts > 0 ? `，還有 ${drafts} 篇草稿等著完成` : ""}。`;
}
