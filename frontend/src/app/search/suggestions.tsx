import Link from "next/link";
import { loadSiteContent } from "../../content/load.ts";
import { postPath, published, taxonCounts } from "../../content/queries.ts";

const TOPICS = 5;
const POSTS = 5;

/** Where to go when a search finds nothing: the topics with the most articles, and the latest articles. */
export function Suggestions() {
  const content = loadSiteContent();
  const posts = published(content).slice(0, POSTS);
  if (posts.length === 0) return null;
  return (
    <section className="search-suggestions" aria-label="建議">
      <p>也可以從這裡開始：</p>
      <h2>熱門主題</h2>
      <ul className="taxon-index">
        {taxonCounts(content, (a) => [a.topic])
          .slice(0, TOPICS)
          .map(({ taxon, count }) => (
            <li key={taxon.slug}>
              <Link href={`/topics/${taxon.slug}/`}>
                {taxon.name}
                <span className="meta">{count}</span>
              </Link>
            </li>
          ))}
      </ul>
      <h2>最新文章</h2>
      <ul>
        {posts.map((a) => (
          <li key={a.docId}>
            <Link href={postPath(a)}>{a.title}</Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
