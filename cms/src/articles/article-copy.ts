import type { DraftContent } from "../api.ts";

/** A new draft's content from an existing draft. The slug, the pin and the published versions belong to the article and stay behind. */
export function copyOf({ title, topic, tags, markdown, excerpt, cover, series }: DraftContent): DraftContent {
  return { title: `${title}（複本）`, topic, tags, markdown, excerpt, cover, series };
}
