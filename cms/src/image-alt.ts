import { Marked } from "marked";

const marked = new Marked();
const MARKER = "\u{F0000}"; // private use, so it is in no article

function imageAlts(markdown: string): string[] {
  const alts: string[] = [];
  marked.walkTokens(marked.lexer(markdown), (token) => {
    if (token.type === "image") alts.push(token.text);
  });
  return alts;
}

/** How many images have no alternative text, which is also their caption. */
export const emptyAltCount = (markdown: string): number => imageAlts(markdown).filter((alt) => alt.trim() === "").length;

/** Where to type the next missing alternative text after `caret`, starting over after the last one. */
export function nextEmptyAlt(markdown: string, caret: number): number | undefined {
  const spots = [...markdown.matchAll(/!\[(?=[\s>]*\])/g)].map((m) => m.index + "![".length);
  // Brackets in a code sample look the same. Only in an image does text typed there become alternative text.
  const isImage = (at: number) => imageAlts(markdown.slice(0, at) + MARKER + markdown.slice(at)).some((alt) => alt.includes(MARKER));
  return [...spots.filter((at) => at > caret), ...spots.filter((at) => at <= caret)].find(isImage);
}

const IMAGE = String.raw`!\[[^\]\n]*\](?:\([^)\n]*\)|\[[^\]\n]*\])`;
const IMAGES = new RegExp(String.raw`${IMAGE}(?:\s*${IMAGE})*`, "g");

/** Where a new image goes: at the caret, or after the images around it when the caret is inside one's Markdown. */
export function imageInsertionPoint(markdown: string, caret: number): number {
  for (const { index, 0: images } of markdown.matchAll(IMAGES)) {
    if (index < caret && caret < index + images.length) {
      const inside = [...images.matchAll(new RegExp(IMAGE, "g"))].some((m) => index + m.index < caret && caret < index + m.index + m[0].length);
      return inside ? index + images.length : caret;
    }
  }
  return caret;
}
