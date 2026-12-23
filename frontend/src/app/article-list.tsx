import Link from "next/link";
import type { CSSProperties } from "react";
import type { PublishedArticle } from "../content/model.ts";
import { bannerOf, coverOf, excerptOf, hueOf, initialOf, thumbnailOf } from "../content/card.ts";
import { postPath } from "../content/queries.ts";
import { BASE_PATH } from "../site.ts";
import { CoverTransition } from "./cover-transition.tsx";
import { NoArticles } from "./empty-state.tsx";
import { PostDate } from "./post-date.tsx";

function ArticleMeta({ article }: { article: PublishedArticle }) {
  return (
    <p className="meta">
      <PostDate date={article.publishedAt} relative />
      <Link href={`/topics/${article.topic.slug}/`} className="tag-chip topic">
        {article.topic.name}
      </Link>
      {article.tags.map((t) => (
        <Link key={t.slug} href={`/tags/${t.slug}/`} className="tag-chip">
          #{t.name}
        </Link>
      ))}
    </p>
  );
}

/** The article's image, or its title's first letter on its topic's colour, so lists keep their rhythm. */
export function Thumbnail({ article }: { article: PublishedArticle }) {
  const image = coverOf(article);
  if (image) return <img className="thumbnail" src={`${BASE_PATH}/${thumbnailOf(image)}`} alt="" loading="lazy" />;
  return (
    <span className="thumbnail thumbnail-letter" style={{ "--hue": hueOf(article.topic) } as CSSProperties} aria-hidden="true">
      {initialOf(article.title)}
    </span>
  );
}

/** With `grid`, wide screens show two columns of cards, and pinned articles across both. */
export function ArticleList({ articles, showPinned = false, grid = false }: { articles: PublishedArticle[]; showPinned?: boolean; grid?: boolean }) {
  if (articles.length === 0) return <NoArticles />;
  return (
    <ul className={grid ? "article-list article-grid" : "article-list"}>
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
            {!isPinned && (
              <CoverTransition article={a}>
                <Thumbnail article={a} />
              </CoverTransition>
            )}
            {isPinned && image && (
              <CoverTransition article={a}>
                <img className="banner" src={`${BASE_PATH}/${bannerOf(image)}`} alt="" loading={i === 0 ? "eager" : "lazy"} />
              </CoverTransition>
            )}
          </li>
        );
      })}
    </ul>
  );
}
