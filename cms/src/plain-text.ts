// Copy of frontend/src/content/plain-text.ts, so the editor counts the same text as the site.

const CODE_BLOCK = /```[\s\S]*?```/g;

/** Markdown reduced to its readable text, without code or image syntax. */
export function plainText(markdown: string): string {
  return markdown
    .replace(CODE_BLOCK, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/^[ \t]*(?:>[ \t]*)+\[![a-z]+\][ \t]*$/gim, " ")
    .replace(/\[\^[^\]\s]+\]:?/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    // Autolinks keep their address; anything else shaped like a tag is dropped.
    .replace(/<((?:[a-z][a-z0-9+.-]*:|[^\s<>@]+@)[^\s<>]*)>/gi, "$1")
    .replace(/<\/?[a-z][a-z0-9-]*(?:\s[^>]*)?\/?>/gi, " ")
    .replace(/^#+\s+/gm, "")
    .replace(/^\s*(?:[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_`>~]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}
