import { plainText } from "./plain-text.ts";

const MAX = 120;
const graphemes = new Intl.Segmenter();

/** Plain-text opening of an article for meta descriptions, cut between
 * characters as people see them, so an emoji is never split. */
export function summary(markdown: string): string {
  const chars = Array.from(graphemes.segment(plainText(markdown)), (s) => s.segment);
  return chars.length > MAX ? `${chars.slice(0, MAX - 1).join("")}…` : chars.join("");
}
