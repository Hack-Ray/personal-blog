import { type Archive, postPath } from "../../content/queries.ts";
import { TIME_ZONE } from "../../site.ts";
import type { ArchiveMonth } from "./month-list.tsx";

const dayFormat = new Intl.DateTimeFormat("zh-TW", { month: "2-digit", day: "2-digit", timeZone: TIME_ZONE });

/** The months as the plain data that MonthList shows. */
export const archiveMonths = (months: Archive[number]["months"]): ArchiveMonth[] =>
  months.map(({ month, articles }) => ({
    month,
    entries: articles.map((a) => ({
      key: a.docId,
      title: a.title,
      href: postPath(a),
      dateTime: a.publishedAt.toISOString(),
      day: dayFormat.format(a.publishedAt),
    })),
  }));
