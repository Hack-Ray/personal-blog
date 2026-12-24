// Copy of frontend/src/content/plain-text.ts, so the editor counts the same text as the site.

const CODE_BLOCK = /(`{3,})[\s\S]*?\1/g;
// Only at the start of a line, because "~~~" also ends sentences.
const TILDE_BLOCK = /^[ \t>]*(?:(?:[-*+]|\d+\.)[ \t]+)?(~{3,})[^\n]*\n(?:[\s\S]*?\n)??[ \t>]*\1~*[ \t]*$/gm;
const CODE_SPAN = /(?<!`)(`{1,2})(?!`)([^\n]*?[^`\n])\1(?!`)/g;

/** Markdown reduced to its readable text, without code blocks or image syntax. */
export function plainText(markdown: string): string {
  // Inline code is set aside, because its characters are not syntax: `SITE_DATA_DIR`, `Promise<T>`.
  // Articles cannot contain NUL, so it marks the places.
  const spans: string[] = [];
  return markdown
    .replace(CODE_BLOCK, " ")
    .replace(TILDE_BLOCK, " ")
    .replace(CODE_SPAN, (_, _ticks, code: string) => `\0${spans.push(code) - 1}\0`)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/^[ \t]*(?:>[ \t]*)+\[![a-z]+\][ \t]*$/gim, " ")
    .replace(/^[ \t]*(?:>[ \t]?)+/gm, "")
    .replace(/^[ \t]*(?:\*[ \t]*){3,}$/gm, " ")
    .replace(/\[\^[^\]\s]+\]:?/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    // Autolinks keep their address; anything else shaped like a tag is dropped.
    .replace(/<((?:[a-z][a-z0-9+.-]*:|[^\s<>@]+@)[^\s<>]*)>/gi, "$1")
    .replace(/<\/?[a-z][a-z0-9-]*(?:\s[^>]*)?\/?>/gi, " ")
    .replace(/^#+\s+/gm, "")
    .replace(/^\s*(?:[-*+]|\d+\.)\s+(?:>[ \t]?)*/gm, "")
    // Only what works as emphasis: my_function, "5 * 3" and "1~3" keep their characters.
    .replace(/~~+/g, "")
    .replace(/~(?=[^\s~])([^~\n]*[^\s~])~/g, "$1")
    .replace(/(?<![\p{L}\p{N}])_+|_+(?![\p{L}\p{N}])/gu, "")
    .replace(/(?<!\s)\*+|\*+(?!\s)/g, "")
    .replace(/`/g, "")
    .split("\0")
    .map((part, i) => (i % 2 === 1 ? spans[Number(part)] : part))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}
