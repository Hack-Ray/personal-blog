import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { taxonDescription } from "../../../content/card.ts";
import { loadSiteContent } from "../../../content/load.ts";
import { inTopic, topics } from "../../../content/queries.ts";
import { collectionPage } from "../../../content/structured-data.ts";
import { ArticleList } from "../../article-list.tsx";
import { JsonLd } from "../../json-ld.tsx";
import { absoluteUrl } from "../../../site.ts";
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
  return {
    title: t.name,
    description: taxonDescription(`${t.name} 主題`, inTopic(loadSiteContent(), t.slug)),
    alternates: { canonical: absoluteUrl(`/topics/${t.slug}/`) },
  };
}

export default async function TopicPage({ params }: Props) {
  const t = await topic(params);
  const articles = inTopic(loadSiteContent(), t.slug);
  return (
    <>
      <JsonLd data={collectionPage(t.name, `/topics/${t.slug}/`, articles)} />
      <h1>{t.name}</h1>
      <ArticleList articles={articles} />
    </>
  );
}
