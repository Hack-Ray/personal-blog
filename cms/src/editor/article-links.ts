import { Marked, type Token } from "marked";
import type { ArticleState, ArticleSummary } from "../api.ts";
import { articleSyntax } from "../markdown/article-syntax.ts";
import { allowedLink } from "../markdown/url-policy.ts";

const DOC_ID = /^[0-9A-HJKMNP-TV-Z]{26}$/;

type Target = Pick<ArticleSummary, "doc_id" | "slug" | "state">;

const NOT_ON_SITE: Record<Exclude<ArticleState, "published">, string> = {
  draft: "文章還沒發布",
  archived: "文章已封存",
  pending_deletion: "文章已刪除",
};

/** The last part of /posts/<segment>/ in a link, resolved as on the page of an article; undefined for any other link. */
function postSegment(href: string): { segment: string; ownSite: boolean } | undefined {
  if (!allowedLink(href) || !URL.canParse(href, "https://site.invalid/posts/this/")) return;
  const url = new URL(href, "https://site.invalid/posts/this/");
  // The site may be served under a path, as on GitHub Pages: /repo/posts/<segment>/.
  const segment = /(?:^|\/)posts\/([^/]+)\/?$/.exec(url.pathname)?.[1];
  if (segment && !/^(this|page)$/.test(segment)) return { segment, ownSite: url.host === "site.invalid" };
}

/** Links in the Markdown to pages of this site's articles, with the article each names. */
function postLinks(markdown: string): { href: string; segment: string; ownSite: boolean }[] {
  const links = new Map<string, { href: string; segment: string; ownSite: boolean }>();
  const walkTokens = (token: Token) => {
    if (token.type !== "link") return;
    const target = postSegment(token.href);
    if (target) links.set(token.href, { href: token.href, ...target });
  };
  // Parsed, not only lexed: footnotes join the other tokens in the parse step.
  new Marked(articleSyntax(), { walkTokens }).parse(markdown);
  return [...links.values()];
}

export const hasPostLinks = (markdown: string): boolean => postLinks(markdown).length > 0;

/** Links to articles that readers cannot open, as messages. `self` is the article being published. */
export function brokenPostLinks(markdown: string, articles: readonly Target[], self: string): string[] {
  return postLinks(markdown).flatMap(({ href, segment, ownSite }) => {
    const target = articles.find((a) => a.doc_id === segment || a.slug === segment);
    // The CMS does not know the site's own address, so a full URL counts only when it names one of its articles by id.
    if (!ownSite && !(target && DOC_ID.test(segment))) return [];
    if (!target) return [`站內連結 ${href} 找不到對應的文章（改過網址的文章請用新網址）`];
    if (target.doc_id === self || target.state === "published") return [];
    return [`站內連結 ${href} 的${NOT_ON_SITE[target.state]}`];
  });
}
