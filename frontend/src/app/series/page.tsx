import type { Metadata } from "next";
import { absoluteUrl } from "../../site.ts";
import { TaxonIndex } from "../../components/taxon-index.tsx";

export const metadata: Metadata = { title: "系列", alternates: { canonical: absoluteUrl("/series/") } };

export default function SeriesIndexPage() {
  return <TaxonIndex kind="series" />;
}
