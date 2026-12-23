const ATTRIBUTES = /\s(?:href|src|alt|title|width|height|start|align|colspan|rowspan)="[^"]*"/g;

/**
 * Turns the output of renderMarkdown into HTML that reads well in a feed reader, which has neither the
 * site's stylesheet nor its scripts: no buttons, icons, classes or colour spans, and only absolute URLs.
 * renderMarkdown escapes "<" and ">" in the author's text, so every "<…>" here is a tag it wrote.
 */
export function feedHtml(html: string, pageUrl: string): string {
  return (
    html
      // Both theme variants of a diagram would show, or neither, as many readers drop SVG.
      .replace(/<div class="diagram">[\s\S]*?aria-label="([^"]*)"[\s\S]*?<div class="diagram-dark">[\s\S]*?<\/svg><\/div><\/div>/g, `<p><a href="${pageUrl}">$1（到網站上看圖）</a></p>`)
      .replace(/<div class="code-bar">[\s\S]*?<\/button><\/div>/g, "")
      .replace(/<button\b[\s\S]*?<\/button>/g, "")
      .replace(/<a class="heading-link"[^>]*><\/a>/g, "")
      .replace(/<svg\b[\s\S]*?<\/svg>/g, "")
      // Task list boxes; many readers drop form fields.
      .replace(/<input\b([^>]*)>/g, (_, attributes: string) => (attributes.includes("checked") ? "☑" : "☐"))
      .replace(/<\/?(?:span|div|section|picture|source)\b[^>]*>/g, "")
      .replace(/<([a-z][a-z0-9]*)(\s[^>]*)>/g, (_, name: string, attributes: string) => {
        const kept = (attributes.match(ATTRIBUTES) ?? []).join("");
        // renderMarkdown writes href first; a quoted " href=" further on is the author's text.
        return `<${name}${kept.replace(/^ href="(?![a-z][a-z0-9+.-]*:)([^"]*)"/i, (_, href: string) => ` href="${new URL(href, pageUrl)}"`)}>`;
      })
  );
}
