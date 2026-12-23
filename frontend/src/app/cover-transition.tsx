import { type ReactElement, ViewTransition } from "react";
import type { PublishedArticle } from "../content/model.ts";

/** Moves an article's image between its card in a list and the top of its page. A page may show each article's only once. */
export function CoverTransition({ article, children }: { article: PublishedArticle; children: ReactElement }) {
  return (
    <ViewTransition name={`cover-${article.docId}`} share="cover" default="none">
      {children}
    </ViewTransition>
  );
}
