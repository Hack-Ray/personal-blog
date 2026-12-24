import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { taxonDescription } from "../../../content/card.ts";
import { topicFeedPath, topicFeedTitle } from "../../../content/feed.ts";
import { loadSiteContent } from "../../../content/load.ts";
import { inTopic, topics } from "../../../content/queries.ts";
import { collectionPage } from "../../../content/structured-data.ts";
import { ArticleList } from "../../../components/article-list.tsx";
import { JsonLd } from "../../../components/json-ld.tsx";
import { absoluteUrl, BASE_PATH } from "../../../site.ts";
import { staticParams } from "../../static-params.ts";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return staticParams(
    "slug",
    topics(loadSiteContent()).map((t) => t.slug),
  );
}

async function topic(params: Props["params"]) {
  const slug = (await params).slug;
  return topics(loadSiteContent()).find((t) => t.slug === slug) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await topic(params);
  const { title } = loadSiteContent().profile.site;
  return {
    title: t.name,
    description: taxonDescription(`${t.name} 主題`, inTopic(loadSiteContent(), t.slug)),
    alternates: {
      canonical: absoluteUrl(`/topics/${t.slug}/`),
      types: { "application/rss+xml": [{ title: topicFeedTitle(t, title), url: absoluteUrl(topicFeedPath(t)) }] },
    },
  };
}

export default async function TopicPage({ params }: Props) {
  const t = await topic(params);
  const articles = inTopic(loadSiteContent(), t.slug);
  return (
    <>
      <JsonLd data={collectionPage(t.name, `/topics/${t.slug}/`, articles)} />
      <h1>{t.name}</h1>
      <p className="meta">
        <a href={`${BASE_PATH}${topicFeedPath(t)}`}>用 RSS 訂閱這個主題</a>
      </p>
      <ArticleList articles={articles} />
    </>
  );
}
