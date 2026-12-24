import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { taxonDescription } from "../../../content/card.ts";
import { loadSiteContent } from "../../../content/load.ts";
import { collectionPage } from "../../../content/structured-data.ts";
import { type YearReview, yearReviewPath, yearReviews } from "../../../content/year-review.ts";
import { absoluteUrl, TIME_ZONE } from "../../../site.ts";
import { JsonLd } from "../../../components/json-ld.tsx";
import { Icon } from "../../../components/site-icon.tsx";
import { Share } from "../../posts/[segment]/share.tsx";
import { staticParams } from "../../static-params.ts";
import { archiveMonths } from "../archive-months.ts";
import { MonthList } from "../month-list.tsx";

type Props = { params: Promise<{ year: string }> };

export const dynamicParams = false;

const reviews = () => yearReviews(loadSiteContent(), TIME_ZONE);
const titleOf = (year: number) => `${year} 年回顧`;

export function generateStaticParams() {
  return staticParams(
    "year",
    reviews().map((r) => String(r.year)),
  );
}

async function find(params: Props["params"]) {
  const { year } = await params;
  const all = reviews();
  const i = all.findIndex((r) => String(r.year) === year);
  if (i < 0) notFound();
  return { review: all[i]!, newer: all[i - 1], older: all[i + 1] };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { review } = await find(params);
  return {
    title: titleOf(review.year),
    description: taxonDescription(`${review.year} 年`, review.articles),
    alternates: { canonical: absoluteUrl(yearReviewPath(review.year)) },
  };
}

function Taxa({ title, kind, counts }: { title: string; kind: "topics" | "series"; counts: YearReview["topics"] }) {
  if (counts.length === 0) return null;
  return (
    <section>
      <h2>{title}</h2>
      <ul className="taxon-index">
        {counts.map(({ taxon, count }) => (
          <li key={taxon.slug}>
            <Link href={`/${kind}/${taxon.slug}/`}>
              {taxon.name}
              <span className="meta">{count}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function YearReviewPage({ params }: Props) {
  const { review, newer, older } = await find(params);
  const { year, articles, months, words, topics, series } = review;
  return (
    <>
      <JsonLd data={collectionPage(titleOf(year), yearReviewPath(year), articles)} />
      <h1>{titleOf(year)}</h1>
      <p>{`這一年發布了 ${articles.length} 篇文章，共約 ${words.toLocaleString("zh-TW")} 字。`}</p>
      <Taxa title="寫了哪些主題" kind="topics" counts={topics} />
      <Taxa title="進行的系列" kind="series" counts={series} />
      <h2>這一年的文章</h2>
      <div className="archive-year">
        <MonthList months={archiveMonths(months)} />
      </div>
      <Share url={absoluteUrl(yearReviewPath(year))} title={`${titleOf(year)} | ${loadSiteContent().profile.site.title}`} label="分享這份回顧" />
      <nav className="year-nav" aria-label="其他年份">
        {older && (
          <Link href={yearReviewPath(older.year)}>
            <Icon name="arrow-left" size={14} className="text-icon" /> {titleOf(older.year)}
          </Link>
        )}
        <Link href="/archive/">所有年份</Link>
        {newer && (
          <Link href={yearReviewPath(newer.year)}>
            {titleOf(newer.year)} <Icon name="arrow-right" size={14} className="text-icon" />
          </Link>
        )}
      </nav>
    </>
  );
}
