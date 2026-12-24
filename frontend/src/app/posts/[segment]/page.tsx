import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { tocHeadings } from "../../../content/headings.ts";
import { loadSiteContent } from "../../../content/load.ts";
import { renderMarkdown } from "../../../content/markdown.ts";
import type { PublishedArticle } from "../../../content/model.ts";
import { findArticle, inSeries, neighbors, postPath, postSegments, related } from "../../../content/queries.ts";
import { blogPosting, breadcrumbList } from "../../../content/structured-data.ts";
import { isOutdated, OUTDATED_YEARS } from "../../../content/outdated.ts";
import { feedbackUrl } from "../../../content/feedback.ts";
import { readingMinutes } from "../../../content/reading.ts";
import { excerptOf } from "../../../content/card.ts";
import { hasGeneratedShareImage, SHARE_IMAGE_HEIGHT, SHARE_IMAGE_WIDTH, shareImageOf } from "../../../content/share-image.ts";
import { ArticleHeader } from "./article-header.tsx";
import { AuthorCard } from "./author-card.tsx";
import { absoluteUrl, BASE_PATH, siteOg } from "../../../site.ts";
import { staticParams } from "../../static-params.ts";
import { JsonLd } from "../../../components/json-ld.tsx";
import { ArticleBody } from "../../../components/article-body.tsx";
import { Thumbnail } from "../../../components/article-list.tsx";
import { PostDate } from "../../../components/post-date.tsx";
import { ArticleToc } from "./article-toc.tsx";
import { Comments } from "./comments.tsx";
import { ReadingProgress } from "./reading-progress.tsx";
import { Icon } from "../../../components/site-icon.tsx";
import { QuoteLink } from "./quote-link.tsx";
import { Share } from "./share.tsx";
import { Sidenotes } from "./sidenotes.tsx";

// next.config.ts inlines it at build time.
const FEEDBACK_REPO = process.env.FEEDBACK_REPO ?? "";

type Props = { params: Promise<{ segment: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return staticParams("segment", postSegments(loadSiteContent()));
}

async function find(params: Props["params"]) {
  const found = findArticle(loadSiteContent(), (await params).segment);
  if (!found) notFound();
  return found;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { article: a, redirect } = await find(params);
  const title = a.state === "archived" ? "文章已封存" : a.title;
  if (redirect) return { title, robots: { index: false }, alternates: { canonical: absoluteUrl(postPath(a)) } };
  if (a.state === "archived") return { title, robots: { index: false } };
  const url = absoluteUrl(postPath(a));
  // Every article has an og:image, so share previews such as iOS's share sheet always have a picture.
  const image = absoluteUrl(`/${shareImageOf(a)}`);
  const drawn = hasGeneratedShareImage(a);
  const images = drawn ? [{ url: image, width: SHARE_IMAGE_WIDTH, height: SHARE_IMAGE_HEIGHT, alt: a.title }] : [image];
  return {
    title: a.title,
    description: excerptOf(a),
    alternates: { canonical: url },
    openGraph: {
      ...siteOg(loadSiteContent().profile.site.title),
      type: "article",
      url,
      title: a.title,
      description: excerptOf(a),
      publishedTime: a.publishedAt.toISOString(),
      modifiedTime: a.updatedAt?.toISOString(),
      section: a.topic.name,
      tags: a.tags.map((t) => t.name),
      images,
    },
    twitter: { card: "summary_large_image", title: a.title, description: excerptOf(a), images: [image] },
  };
}

function NeighborCard({ article, rel }: { article: PublishedArticle; rel: "prev" | "next" }) {
  return (
    <Link href={postPath(article)} rel={rel}>
      <Thumbnail article={article} />
      <span>
        <span className="meta">
          {rel === "prev" && <Icon name="arrow-left" size={14} className="text-icon" />}
          {rel === "prev" ? " 較舊" : "較新 "}
          {rel === "next" && <Icon name="arrow-right" size={14} className="text-icon" />}
        </span>
        {article.title}
      </span>
    </Link>
  );
}

export default async function PostPage({ params }: Props) {
  const { article: a, redirect } = await find(params);
  // GitHub Pages cannot send a redirect status, so an earlier URL is a page that refreshes to the current one.
  if (redirect) {
    return (
      <>
        <meta httpEquiv="refresh" content={`0; url=${BASE_PATH}${postPath(a)}`} />
        <h1>文章已搬到新網址</h1>
        <p>
          <Link href={postPath(a)}>前往文章</Link>
        </p>
      </>
    );
  }
  if (a.state === "archived") {
    return (
      <>
        <h1>文章已封存</h1>
        <p>此文章已下架，內容目前不公開。</p>
      </>
    );
  }
  const html = renderMarkdown(a.markdown, BASE_PATH);
  const toc = tocHeadings(a.markdown);
  const { newer, older } = neighbors(loadSiteContent(), a.docId);
  const relatedArticles = related(loadSiteContent(), a.docId);
  const series = a.series && inSeries(loadSiteContent(), a.series.slug);
  const part = (series?.findIndex((s) => s.docId === a.docId) ?? 0) + 1;
  return (
    <article>
      <JsonLd data={blogPosting(a, loadSiteContent().profile)} />
      <JsonLd data={breadcrumbList(a, loadSiteContent().profile.site.title)} />
      <ReadingProgress />
      <ArticleHeader article={a} author={loadSiteContent().profile} readingMinutes={readingMinutes(a.markdown)} />
      {/* Judged at build time, so the notice appears with the first deploy after the article gets that old. */}
      {isOutdated(a, new Date()) && (
        <p className="callout callout-warning" role="note">
          這篇文章最後更新於 <PostDate date={a.updatedAt ?? a.publishedAt} />，已超過 {OUTDATED_YEARS} 年，部分內容可能已經過時。
        </p>
      )}
      {a.series && series && (
        <nav className="series" aria-label={`系列：${a.series.name}`}>
          <details>
            <summary>
              <span className="series-title">系列：{a.series.name}</span>
              <span className="meta">{`第 ${part} 篇，共 ${series.length} 篇`}</span>
              <span className="series-progress" aria-hidden="true">
                <span style={{ width: `${(part / series.length) * 100}%` }} />
              </span>
            </summary>
            <ol>
              {series.map((s) => (
                <li key={s.docId}>
                  {s.docId === a.docId ? (
                    <span aria-current="page">{s.title}</span>
                  ) : (
                    <Link href={postPath(s)}>{s.title}</Link>
                  )}
                </li>
              ))}
            </ol>
            <p>
              <Link href={`/series/${a.series.slug}/`}>系列介紹頁</Link>
            </p>
          </details>
        </nav>
      )}
      {toc.length > 0 && <ArticleToc headings={toc} />}
      <ArticleBody html={html} />
      <Sidenotes html={html} />
      <QuoteLink />
      <AuthorCard author={loadSiteContent().profile} />
      {relatedArticles.length > 0 && (
        <section className="related" aria-labelledby="related-title">
          <h2 id="related-title">相關文章</h2>
          <ul>
            {relatedArticles.map((r) => (
              <li key={r.docId}>
                <Link href={postPath(r)}>
                  <Thumbnail article={r} />
                  <span>{r.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(newer || older) && (
        <nav className="post-nav" aria-label="上下篇文章">
          {older && <NeighborCard article={older} rel="prev" />}
          {newer && <NeighborCard article={newer} rel="next" />}
        </nav>
      )}
      <Share url={absoluteUrl(postPath(a))} title={a.title} />
      {FEEDBACK_REPO && (
        <p className="report meta">
          內容有誤？
          <a href={feedbackUrl(FEEDBACK_REPO, absoluteUrl(postPath(a)), a.title)} target="_blank" rel="noopener noreferrer">
            到 GitHub 回報
          </a>
        </p>
      )}
      <Comments docId={a.docId} />
    </article>
  );
}
