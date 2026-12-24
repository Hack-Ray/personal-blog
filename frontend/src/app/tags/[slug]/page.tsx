import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { taxonDescription } from "../../../content/card.ts";
import { loadSiteContent } from "../../../content/load.ts";
import { isThinTag, tags, withTag } from "../../../content/queries.ts";
import { collectionPage } from "../../../content/structured-data.ts";
import { ArticleList } from "../../../components/article-list.tsx";
import { JsonLd } from "../../../components/json-ld.tsx";
import { absoluteUrl } from "../../../site.ts";
import { staticParams } from "../../static-params.ts";

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return staticParams(
    "slug",
    tags(loadSiteContent()).map((t) => t.slug),
  );
}

async function tag(params: Props["params"]) {
  const slug = (await params).slug;
  return tags(loadSiteContent()).find((t) => t.slug === slug) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await tag(params);
  return {
    title: `#${t.name}`,
    description: taxonDescription(`#${t.name} 標籤`, withTag(loadSiteContent(), t.slug)),
    alternates: { canonical: absoluteUrl(`/tags/${t.slug}/`) },
    ...(isThinTag(loadSiteContent(), t.slug) && { robots: { index: false, follow: true } }),
  };
}

export default async function TagPage({ params }: Props) {
  const t = await tag(params);
  const articles = withTag(loadSiteContent(), t.slug);
  return (
    <>
      <JsonLd data={collectionPage(`#${t.name}`, `/tags/${t.slug}/`, articles)} />
      <h1>#{t.name}</h1>
      <ArticleList articles={articles} />
    </>
  );
}
