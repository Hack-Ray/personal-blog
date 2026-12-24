import { plainText } from "./plain-text.ts";

const MAX = 120;
const graphemes = new Intl.Segmenter();

/** Plain-text opening of an article for meta descriptions, cut between
 * characters as people see them, so an emoji is never split. */
export function summary(markdown: string): string {
  const text = plainText(markdown);
  let count = 0;
  let cut = 0;
  for (const { index } of graphemes.segment(text)) {
    if (count === MAX) return `${text.slice(0, cut)}…`;
    if (count === MAX - 1) cut = index;
    count++;
  }
  return text;
}
