import Link from "next/link";
import { authorImageOf } from "../../../content/card.ts";
import type { Profile } from "../../../content/model.ts";
import { BASE_PATH } from "../../../site.ts";

/** Who wrote the article, after its text, and how to follow what comes next. */
export function AuthorCard({ author }: { author: Profile }) {
  return (
    <aside className="author-card" aria-label="作者">
      <img src={`${BASE_PATH}/${authorImageOf(author)}`} alt="" width="56" height="56" loading="lazy" />
      <div>
        <Link href="/about/" rel="author">
          {author.name}
        </Link>
        {author.headline && <p>{author.headline}</p>}
        <p>
          讀完了！用 <a href={`${BASE_PATH}/feed.xml`}>RSS</a> 訂閱，有新文章就會收到。
        </p>
      </div>
    </aside>
  );
}
