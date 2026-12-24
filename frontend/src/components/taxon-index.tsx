import Link from "next/link";
import { loadSiteContent } from "../content/load.ts";
import type { PublishedArticle, Taxon } from "../content/model.ts";
import { taxonCounts } from "../content/queries.ts";
import { EmptyState, NoArticles } from "./empty-state.tsx";

const KINDS = {
  topics: { label: "主題", of: (a: PublishedArticle): Taxon[] => [a.topic] },
  tags: { label: "標籤", of: (a: PublishedArticle): Taxon[] => a.tags },
  series: { label: "系列", of: (a: PublishedArticle): Taxon[] => (a.series ? [a.series] : []) },
};

/** The /topics/, /tags/ and /series/ pages: every topic, tag or series with its article count. */
export function TaxonIndex({ kind }: { kind: keyof typeof KINDS }) {
  const content = loadSiteContent();
  const tabs = Object.entries(KINDS).map(([k, { label, of }]) => ({ k, label, counts: taxonCounts(content, of) }));
  const { label, counts } = tabs.find(({ k }) => k === kind)!;
  const missing = content.articles.some((a) => a.state === "published") ? (
    <EmptyState title={`還沒有任何${label}`}>
      {`有文章歸到${label}後，會列在這裡。`}可以先逛逛<Link href="/posts/">所有文章</Link>。
    </EmptyState>
  ) : (
    <NoArticles />
  );
  return (
    <>
      <nav className="taxon-tabs" aria-label="分類">
        {tabs
          // Series are optional, so a site without any does not link to an empty page.
          .filter((t) => t.k !== "series" || t.counts.length > 0)
          .map((t) => (
            <Link key={t.k} href={`/${t.k}/`} aria-current={t.k === kind ? "page" : undefined}>
              {t.label}
            </Link>
          ))}
      </nav>
      <h1>{label}</h1>
      {counts.length === 0 ? (
        missing
      ) : (
        <ul className="taxon-cards">
          {counts.map(({ taxon, count, latest }) => (
            <li key={taxon.slug}>
              <Link href={`/${kind}/${taxon.slug}/`}>
                <span>
                  <strong>{kind === "tags" ? `#${taxon.name}` : taxon.name}</strong>
                  <span className="meta">{`${count} 篇`}</span>
                </span>
                <span className="meta">{`最新：${latest.title}`}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
