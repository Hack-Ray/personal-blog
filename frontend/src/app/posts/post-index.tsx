import Link from "next/link";
import { loadSiteContent } from "../../content/load.ts";
import { page, pageNumbers } from "../../content/queries.ts";
import { collectionPage } from "../../content/structured-data.ts";
import { ArticleList } from "../article-list.tsx";
import { JsonLd } from "../json-ld.tsx";

export const pageHref = (n: number) => (n === 1 ? "/posts/" : `/posts/page/${n}/`);

/** One page of /posts/; page 1 is /posts/ itself. */
export function PostIndex({ n }: { n: number }) {
  const { articles, pages } = page(loadSiteContent(), n);
  return (
    <>
      <JsonLd data={collectionPage("文章", pageHref(n), articles)} />
      <h1>文章</h1>
      <p className="meta">
        <Link href="/archive/">依年份瀏覽所有文章（可由舊到新排序）</Link>
      </p>
      <ArticleList articles={articles} />
      {pages > 1 && (
        <nav className="pagination" aria-label="分頁">
          {n > 1 && (
            <Link href={pageHref(n - 1)} rel="prev" className="button">
              ← 上一頁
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
              下一頁 →
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
