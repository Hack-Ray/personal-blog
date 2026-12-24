import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { taxonDescription } from "../../../content/card.ts";
import { loadSiteContent } from "../../../content/load.ts";
import { inSeries, seriesList } from "../../../content/queries.ts";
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
    seriesList(loadSiteContent()).map((t) => t.slug),
  );
}

async function series(params: Props["params"]) {
  const slug = (await params).slug;
  return seriesList(loadSiteContent()).find((t) => t.slug === slug) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = await series(params);
  return {
    title: t.name,
    description: taxonDescription(`${t.name} 系列`, inSeries(loadSiteContent(), t.slug)),
    alternates: { canonical: absoluteUrl(`/series/${t.slug}/`) },
  };
}

export default async function SeriesPage({ params }: Props) {
  const t = await series(params);
  const articles = inSeries(loadSiteContent(), t.slug);
  return (
    <>
      <JsonLd data={collectionPage(t.name, `/series/${t.slug}/`, articles)} />
      <h1>{t.name}</h1>
      <p className="meta">{`系列文章，共 ${articles.length} 篇，由舊到新排列。`}</p>
      <ArticleList articles={articles} />
    </>
  );
}
