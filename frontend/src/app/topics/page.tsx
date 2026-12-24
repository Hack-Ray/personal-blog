import type { Metadata } from "next";
import { absoluteUrl } from "../../site.ts";
import { TaxonIndex } from "../../components/taxon-index.tsx";

export const metadata: Metadata = { title: "主題", alternates: { canonical: absoluteUrl("/topics/") } };

export default function TopicsPage() {
  return <TaxonIndex kind="topics" />;
}
