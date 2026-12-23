import Link from "next/link";

export type ArchiveEntry = { key: string; title: string; href: string; dateTime: string; day: string };
export type ArchiveMonth = { month: number; entries: ArchiveEntry[] };

/** The months of one year with their articles; goes inside an .archive-year element. */
export function MonthList({ months }: { months: ArchiveMonth[] }) {
  return months.map(({ month, entries }) => (
    <div key={month}>
      <h3>{`${month} 月`}</h3>
      <ul className="archive-list">
        {entries.map((e) => (
          <li key={e.key}>
            <time className="meta" dateTime={e.dateTime}>
              {e.day}
            </time>
            <Link href={e.href}>{e.title}</Link>
          </li>
        ))}
      </ul>
    </div>
  ));
}
