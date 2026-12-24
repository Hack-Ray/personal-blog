import type { DraftContent } from "../api.ts";

const slugs = (taxa: { slug: string }[]) => taxa.map((t) => t.slug).sort().join();

/**
 * What the draft would change on the site, as the labels the editor uses. Taxa compare by slug:
 * a new name reaches published articles without publishing them again.
 */
export function changedFields(published: DraftContent, draft: DraftContent): string[] {
  const changed: [string, boolean][] = [
    ["標題", published.title !== draft.title],
    ["Topic", published.topic.slug !== draft.topic.slug],
    ["Tags", slugs(published.tags) !== slugs(draft.tags)],
    ["系列", published.series?.slug !== draft.series?.slug],
    ["封面圖", published.cover !== draft.cover],
    ["摘要", published.excerpt !== draft.excerpt.trim()],
    ["內文", published.markdown !== draft.markdown],
  ];
  return changed.filter(([, differs]) => differs).map(([label]) => label);
}
