import { plainText } from "./plain-text.ts";

// Copy of frontend/src/content/reading.ts, so the editor shows the reading time the site will show.

const CJK = /[\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\u3040-\u30FF\uAC00-\uD7AF]/gu;
const CJK_PER_MINUTE = 400;
const WORDS_PER_MINUTE = 200;

function count(markdown: string): { cjk: number; words: number } {
  const text = plainText(markdown);
  return {
    cjk: text.match(CJK)?.length ?? 0,
    words: text.replace(CJK, " ").split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length,
  };
}

/** Length of an article: each CJK character and each other word counts as one. */
export function wordCount(markdown: string): number {
  const { cjk, words } = count(markdown);
  return cjk + words;
}

/** Minutes to read an article: CJK characters at 400/min, other words at 200/min, at least 1. */
export function readingMinutes(markdown: string): number {
  const { cjk, words } = count(markdown);
  return Math.max(1, Math.ceil(cjk / CJK_PER_MINUTE + words / WORDS_PER_MINUTE));
}
