import type { Metadata } from "next";
import Link from "next/link";
import { loadSiteContent } from "../content/load.ts";
import { pinned, postPath, published, readingPaths } from "../content/queries.ts";
import { collectionPage, webSite } from "../content/structured-data.ts";
import { absoluteUrl, BASE_PATH } from "../site.ts";
import { ArticleList } from "../components/article-list.tsx";
import { JsonLd } from "../components/json-ld.tsx";

export const metadata: Metadata = { alternates: { canonical: absoluteUrl("/") } };

const LATEST = 6;
const SERIES = 3;

export default function HomePage() {
  const content = loadSiteContent();
  const { title, description } = content.profile.site;
  const top = pinned(content);
  const latest = published(content)
    .filter((a) => !a.pinnedAt)
    .slice(0, LATEST);
  const paths = readingPaths(content);
  const listed = [...top, ...latest];
  return (
    <>
      <JsonLd data={webSite(content.profile.site)} />
      <JsonLd data={collectionPage(title, "/", listed)} />
      <section className="hero">
        <img src={`${BASE_PATH}/icon.svg`} alt="" width="80" height="80" />
        <div>
          <h1>{title}</h1>
          {description && <p className="site-intro">{description}</p>}
          <p className="hero-actions">
            <Link href="/posts/" className="button button-primary">
              看文章
            </Link>
            <Link href="/about/" className="button">
              關於我
            </Link>
          </p>
        </div>
      </section>
      <h2>最新文章</h2>
      <ArticleList articles={listed} showPinned grid />
      {listed.length > 0 && (
        <p>
          <Link href="/posts/">所有文章</Link>
        </p>
      )}
      {paths.length > 0 && (
        <section aria-labelledby="start-title">
          <h2 id="start-title">從系列開始讀</h2>
          <p className="meta">第一次來的話，可以選一個系列，從第一篇依序往下讀。</p>
          <ul className="start-series">
            {paths.slice(0, SERIES).map(({ series, articles }) => (
              <li key={series.slug}>
                <h3>
                  <Link href={`/series/${series.slug}/`}>{series.name}</Link>
                  <span className="meta">{`共 ${articles.length} 篇`}</span>
                </h3>
                <p>
                  第一篇：<Link href={postPath(articles[0]!)}>{articles[0]!.title}</Link>
                </p>
              </li>
            ))}
          </ul>
          {paths.length > SERIES && (
            <p>
              <Link href="/series/">所有系列</Link>
            </p>
          )}
        </section>
      )}
    </>
  );
}
