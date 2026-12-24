import type { Metadata } from "next";
import { loadSiteContent } from "../../content/load.ts";
import { archive, published } from "../../content/queries.ts";
import { yearReviewPath } from "../../content/year-review.ts";
import { absoluteUrl, TIME_ZONE } from "../../site.ts";
import { NoArticles } from "../../components/empty-state.tsx";
import { archiveMonths } from "./archive-months.ts";
import { SortableList } from "./sortable-list.tsx";

export const metadata: Metadata = { title: "歸檔", alternates: { canonical: absoluteUrl("/archive/") } };

export default function ArchivePage() {
  const years = archive(published(loadSiteContent()), TIME_ZONE);
  return (
    <>
      <h1>歸檔</h1>
      {years.length === 0 ? (
        <NoArticles />
      ) : (
        <SortableList years={years.map(({ year, months }) => ({ year, review: yearReviewPath(year), months: archiveMonths(months) }))} />
      )}
    </>
  );
}
