import Link from "next/link";
import { authorImageOf } from "../../../content/card.ts";
import type { Profile } from "../../../content/model.ts";
import { BASE_PATH } from "../../../site.ts";

/** Who wrote the article, after its text. Without a headline it would only repeat the byline at the top. */
export function AuthorCard({ author }: { author: Profile }) {
  if (!author.headline) return null;
  return (
    <aside className="author-card" aria-label="作者">
      <img src={`${BASE_PATH}/${authorImageOf(author)}`} alt="" width="56" height="56" loading="lazy" />
      <div>
        <Link href="/about/" rel="author">
          {author.name}
        </Link>
        <p>{author.headline}</p>
      </div>
    </aside>
  );
}
