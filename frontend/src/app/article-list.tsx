import Link from "next/link";
import type { PublishedArticle } from "../content/model.ts";
import { bannerOf, coverOf, excerptOf, thumbnailOf } from "../content/card.ts";
import { postPath } from "../content/queries.ts";
import { BASE_PATH, TIME_ZONE } from "../site.ts";

const dateFormat = new Intl.DateTimeFormat("zh-TW", { dateStyle: "medium", timeZone: TIME_ZONE });

/** The article page passes author, readingMinutes and showUpdated; lists keep the line short. */
export function ArticleMeta({
  article,
  author,
  readingMinutes,
  showUpdated = false,
}: {
  article: PublishedArticle;
  author?: string;
  readingMinutes?: number;
  showUpdated?: boolean;
}) {
  return (
    <p className="meta">
      {author && (
        <>
          <Link href="/about/" rel="author">
            {author}
          </Link>
          {" · "}
        </>
      )}
      <time dateTime={article.publishedAt.toISOString()}>{dateFormat.format(article.publishedAt)}</time>
      {showUpdated && article.updatedAt && (
        <>
          {" · 更新於 "}
          <time dateTime={article.updatedAt.toISOString()}>{dateFormat.format(article.updatedAt)}</time>
        </>
      )}
      {" · "}
      <Link href={`/topics/${article.topic.slug}/`}>{article.topic.name}</Link>
      {article.tags.map((t) => (
        <span key={t.slug}>
          {" · "}
          <Link href={`/tags/${t.slug}/`}>#{t.name}</Link>
        </span>
      ))}
      {readingMinutes !== undefined && ` · 約 ${readingMinutes} 分鐘`}
    </p>
  );
}

export function ArticleList({ articles, showPinned = false }: { articles: PublishedArticle[]; showPinned?: boolean }) {
  return (
    <ul className="article-list">
      {articles.map((a, i) => {
        const image = coverOf(a);
        const isPinned = showPinned && a.pinnedAt !== undefined;
        return (
          <li key={a.docId} className={isPinned ? "article-card pinned-card" : "article-card"}>
            <div>
              {isPinned && <span className="pin-badge">置頂</span>}
              <Link href={postPath(a)} className="post-link">
                {a.title}
              </Link>
              <ArticleMeta article={a} />
              <p className="excerpt">{excerptOf(a)}</p>
            </div>
            {image &&
              (isPinned ? (
                <img className="banner" src={`${BASE_PATH}/${bannerOf(image)}`} alt="" loading={i === 0 ? "eager" : "lazy"} />
              ) : (
                <img className="thumbnail" src={`${BASE_PATH}/${thumbnailOf(image)}`} alt="" loading="lazy" />
              ))}
          </li>
        );
      })}
    </ul>
  );
}
