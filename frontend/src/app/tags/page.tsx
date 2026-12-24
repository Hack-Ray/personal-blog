import type { Metadata } from "next";
import { absoluteUrl } from "../../site.ts";
import { TaxonIndex } from "../../components/taxon-index.tsx";

export const metadata: Metadata = { title: "標籤", alternates: { canonical: absoluteUrl("/tags/") } };

export default function TagsPage() {
  return <TaxonIndex kind="tags" />;
}
