"use client";

import Link from "next/link";
import { useState } from "react";
import { type ArchiveMonth, MonthList } from "./month-list.tsx";

type ArchiveYears = { year: number; review: string; months: ArchiveMonth[] }[];

const reversed = (years: ArchiveYears): ArchiveYears =>
  years.toReversed().map(({ months, ...year }) => ({ ...year, months: months.toReversed().map(({ month, entries }) => ({ month, entries: entries.toReversed() })) }));

// Receives the list once, newest first, as plain data; the other order is derived here.
export function SortableList({ years }: { years: ArchiveYears }) {
  const [newestFirst, setNewestFirst] = useState(true);
  const shown = newestFirst ? years : reversed(years);
  return (
    <>
      <button type="button" className="button archive-sort" onClick={() => setNewestFirst((v) => !v)}>
        {newestFirst ? "由新到舊" : "由舊到新"}
      </button>
      {shown.map(({ year, review, months }) => (
        <section key={year} className="archive-year">
          <h2>{`${year} 年`}</h2>
          <p className="meta">
            <Link href={review}>{`${year} 年回顧`}</Link>
          </p>
          <MonthList months={months} />
        </section>
      ))}
    </>
  );
}
