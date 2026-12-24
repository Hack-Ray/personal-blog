import Link from "next/link";
import { authorImageOf, bannerOf, headerCoverOf } from "../../../content/card.ts";
import type { Profile, PublishedArticle } from "../../../content/model.ts";
import { BASE_PATH } from "../../../site.ts";
import { CoverTransition } from "../../../components/cover-transition.tsx";
import { PostDate } from "../../../components/post-date.tsx";

/** The top of an article page: topic, title, the author's excerpt, who wrote it and when, tags and cover. */
export function ArticleHeader({ article: a, author, readingMinutes }: { article: PublishedArticle; author: Profile; readingMinutes: number }) {
  const cover = headerCoverOf(a);
  return (
    <div className="article-header">
      {/* The article itself is left out: its title follows as the h1. */}
      <nav className="breadcrumb" aria-label="麵包屑">
        <ol>
          <li>
            <Link href="/">首頁</Link>
          </li>
          <li>
            <Link href={`/topics/${a.topic.slug}/`} className="topic-chip">
              {a.topic.name}
            </Link>
          </li>
        </ol>
      </nav>
      <h1>{a.title}</h1>
      {/* Without an excerpt of its own, a summary here would repeat the article's first lines. */}
      {a.excerpt && <p className="article-subtitle">{a.excerpt}</p>}
      <div className="byline meta">
        <img src={`${BASE_PATH}/${authorImageOf(author)}`} alt="" width="40" height="40" />
        <div>
          <Link href="/about/" rel="author">
            {author.name}
          </Link>
          <p>
            <PostDate date={a.publishedAt} />
            {a.updatedAt && (
              <>
                {" · 更新於 "}
                <PostDate date={a.updatedAt} />
              </>
            )}
            {` · 約 ${readingMinutes} 分鐘`}
          </p>
        </div>
      </div>
      {a.tags.length > 0 && (
        <p className="article-tags meta">
          {a.tags.map((t) => (
            <Link key={t.slug} href={`/tags/${t.slug}/`}>
              #{t.name}
            </Link>
          ))}
        </p>
      )}
      {cover && (
        <CoverTransition article={a}>
          <img className="article-cover" src={`${BASE_PATH}/${bannerOf(cover)}`} alt="" fetchPriority="high" />
        </CoverTransition>
      )}
    </div>
  );
}
