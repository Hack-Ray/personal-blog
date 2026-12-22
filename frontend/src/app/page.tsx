import type { Metadata } from "next";
import Link from "next/link";
import { loadSiteContent } from "../content/load.ts";
import { pinned, published } from "../content/queries.ts";
import { jsonLd, webSite } from "../content/structured-data.ts";
import { absoluteUrl, BASE_PATH } from "../site.ts";
import { ArticleList } from "./article-list.tsx";

export const metadata: Metadata = { alternates: { canonical: absoluteUrl("/") } };

const LATEST = 5;

export default function HomePage() {
  const content = loadSiteContent();
  const { title, description } = content.profile.site;
  const top = pinned(content);
  const latest = published(content)
    .filter((a) => !a.pinnedAt)
    .slice(0, LATEST);
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(webSite(content.profile.site)) }} />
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
      <ArticleList articles={[...top, ...latest]} showPinned />
      <p>
        <Link href="/posts/">所有文章</Link>
      </p>
    </>
  );
}
