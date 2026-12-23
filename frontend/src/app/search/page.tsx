import type { Metadata } from "next";
import { absoluteUrl } from "../../site.ts";
import { SearchResults } from "./search-results.tsx";
import { Suggestions } from "./suggestions.tsx";

export const metadata: Metadata = {
  title: "搜尋",
  robots: { index: false, follow: true },
  alternates: { canonical: absoluteUrl("/search/") },
};

export default function SearchPage() {
  return (
    <div className="search-page">
      <h1>搜尋</h1>
      <SearchResults>
        <Suggestions />
      </SearchResults>
    </div>
  );
}
