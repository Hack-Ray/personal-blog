/** A place in the page's text: a block, such as a paragraph, and an offset in its text. */
export interface TextPoint {
  block: number;
  offset: number;
}

// Up to this many characters a passage goes into the link whole; a longer one only by its first and last words.
const WHOLE_MAX = 60;
const EDGE = 20;

const words = new Intl.Segmenter(undefined, { granularity: "word" });

// Browsers only match a fragment that starts and ends between words, in Chinese too, so half a word grows to a whole one.
const wordStart = (text: string, offset: number) => words.segment(text).containing(offset)?.index ?? text.length;
const wordEnd = (text: string, offset: number) => {
  const word = offset > 0 ? words.segment(text).containing(offset - 1) : undefined;
  return word ? word.index + word.segment.length : 0;
};

// "-", "," and "&" separate the parts of a fragment.
const encode = (text: string) => encodeURIComponent(text.trim()).replaceAll("-", "%2D");

/**
 * The part of a URL that makes a browser scroll to a passage and mark it (https://wicg.github.io/scroll-to-text-fragment/).
 * `blocks` is the article's text in order, with null where the page shows text that changes, such as a button's label.
 * `earlier` is the page's text above the article. A browser takes the first match, so a passage that occurs before gets
 * the words around it as context. Undefined for a blank passage.
 */
export function textFragment(blocks: (string | null)[], start: TextPoint, end: TextPoint, earlier = ""): string | undefined {
  const at = (block: number) => blocks[block] ?? "";
  let { block: first, offset: from } = start;
  let { block: last, offset: to } = end;
  while (first < last && at(first).slice(from).trim() === "") [first, from] = [first + 1, 0];
  while (last > first && at(last).slice(0, to).trim() === "") [last, to] = [last - 1, at(last - 1).length];
  const head = at(first);
  const tail = at(last);
  if (head.slice(from, first === last ? to : undefined).trim() === "") return undefined;
  from = wordStart(head, head.length - head.slice(from).trimStart().length);
  to = wordEnd(tail, tail.slice(0, to).trimEnd().length);

  const whole = first === last && to - from <= WHOLE_MAX;
  const opening = head.slice(from, whole ? to : wordEnd(head, Math.min(from + EDGE, head.length)));
  const closing = whole ? "" : `,${encode(tail.slice(wordStart(tail, Math.max(to - EDGE, 0)), to))}`;
  const needle = opening.trim().toLowerCase();
  const occursIn = (text: string | null) => text?.toLowerCase().includes(needle);
  const repeats = [earlier, ...blocks.slice(0, first), head.slice(0, from + needle.length - 1)].some(occursIn);
  if (!repeats) return `#:~:text=${encode(opening)}${closing}`;

  // The nearest text on either side, unless changing text is in between.
  const before = [...blocks.slice(0, first), head.slice(0, from)].findLast((b) => b === null || b.trim() !== "")?.trimEnd();
  if (before) return `#:~:text=${encode(before.slice(wordStart(before, Math.max(before.length - EDGE, 0))))}-,${encode(opening)}${closing}`;
  const after = [tail.slice(to), ...blocks.slice(last + 1)].find((b) => b === null || b.trim() !== "")?.trimStart();
  return `#:~:text=${encode(opening)}${closing}${after ? `,-${encode(after.slice(0, wordEnd(after, Math.min(EDGE, after.length))))}` : ""}`;
}
