import Link from "next/link";
import { loadSiteContent } from "../../content/load.ts";
import { page, pageNumbers, taxonCounts } from "../../content/queries.ts";
import { collectionPage } from "../../content/structured-data.ts";
import { ArticleList } from "../../components/article-list.tsx";
import { Icon } from "../../components/site-icon.tsx";
import { JsonLd } from "../../components/json-ld.tsx";

// The ones with the most articles; more would push the articles off a phone's screen.
const TOPICS = 8;

export const pageHref = (n: number) => (n === 1 ? "/posts/" : `/posts/page/${n}/`);

/** One page of /posts/; page 1 is /posts/ itself. */
export function PostIndex({ n }: { n: number }) {
  const { articles, pages } = page(loadSiteContent(), n);
  const topics = taxonCounts(loadSiteContent(), (a) => [a.topic]);
  return (
    <>
      <JsonLd data={collectionPage("文章", pageHref(n), articles)} />
      <h1>文章</h1>
      {articles.length > 0 && (
        <p className="meta">
          <Link href="/archive/">依年份瀏覽所有文章（可由舊到新排序）</Link>
        </p>
      )}
      {topics.length > 1 && (
        <nav aria-label="依主題瀏覽">
          <ul className="taxon-index">
            {topics.slice(0, TOPICS).map(({ taxon, count }) => (
              <li key={taxon.slug}>
                <Link href={`/topics/${taxon.slug}/`}>
                  {taxon.name}
                  <span className="meta">{count}</span>
                </Link>
              </li>
            ))}
            {topics.length > TOPICS && (
              <li>
                <Link href="/topics/">所有主題</Link>
              </li>
            )}
          </ul>
        </nav>
      )}
      <ArticleList articles={articles} />
      {pages > 1 && (
        <nav className="pagination" aria-label="分頁">
          {n > 1 && (
            <Link href={pageHref(n - 1)} rel="prev" className="button">
              <Icon name="arrow-left" />
              上一頁
            </Link>
          )}
          <ol>
            {pageNumbers(n, pages).map((p, i) => (
              <li key={i}>
                {p === "gap" ? (
                  "…"
                ) : (
                  <Link href={pageHref(p)} aria-label={`第 ${p} 頁`} aria-current={p === n ? "page" : undefined}>
                    {p}
                  </Link>
                )}
              </li>
            ))}
          </ol>
          {n < pages && (
            <Link href={pageHref(n + 1)} rel="next" className="button">
              下一頁
              <Icon name="arrow-right" />
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
