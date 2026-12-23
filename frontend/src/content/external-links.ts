import { Marked } from "marked";
import { absoluteUrl } from "../site.ts";
import type { SiteContent } from "./model.ts";
import { postPath, published } from "./queries.ts";
import { migrateSiteLink } from "./site-links.ts";

const MARKDOWN = new Marked();

/** Links under a legacy root are left out: the site turns them into its own (LEGACY_SITE_URLS). */
function urlsIn(markdown: string, legacyRoots: readonly string[]): string[] {
  const urls: string[] = [];
  MARKDOWN.walkTokens(MARKDOWN.lexer(markdown), (token) => {
    if (token.type !== "link" && token.type !== "image") return;
    if (token.type === "link" && migrateSiteLink(token.href, "", legacyRoots) !== token.href) return;
    urls.push(token.href.replace(/&amp;/g, "&"));
  });
  return urls;
}

/** Every http(s) address the published articles and the About page link to or load, without its #fragment,
 * with the pages it is on. */
export function externalLinks(content: SiteContent, legacyRoots: readonly string[] = []): Map<string, Set<string>> {
  const { intro, now, links, projects } = content.profile;
  const pages = [
    ...published(content).map((a) => ({ page: absoluteUrl(postPath(a)), urls: urlsIn(a.markdown, legacyRoots) })),
    {
      page: absoluteUrl("/about/"),
      urls: [...urlsIn(intro, legacyRoots), ...urlsIn(now?.text ?? "", legacyRoots), ...links.map((l) => l.url), ...projects.flatMap((p) => [p.url, p.demo, p.source].filter((u) => u !== undefined))],
    },
  ];
  const found = new Map<string, Set<string>>();
  for (const { page, urls } of pages) {
    for (const raw of urls) {
      if (!/^https?:/i.test(raw) || !URL.canParse(raw)) continue;
      const url = new URL(raw);
      url.hash = "";
      found.set(url.href, (found.get(url.href) ?? new Set()).add(page));
    }
  }
  return found;
}

export type LinkResult = { state: "ok" } | { state: "refused" | "broken"; reason: string };

/** Only answers that mean the page is gone or the site is down count as broken. Many sites answer
 * automated requests with 401, 403 or 429 while readers see the page, so those say nothing. */
export function classify(status: number): LinkResult {
  if (status < 400) return { state: "ok" };
  const broken = status === 404 || status === 410 || (status >= 500 && status < 600);
  return { state: broken ? "broken" : "refused", reason: `HTTP ${status}` };
}

/** The GitHub issue's text; "" when no link is broken. */
export function brokenLinksReport(links: Map<string, Set<string>>, results: Map<string, LinkResult>): string {
  const broken = [...results].flatMap(([url, r]) => (r.state === "broken" ? [{ url, reason: r.reason }] : []));
  if (broken.length === 0) return "";
  const refused = [...results.values()].filter((r) => r.state === "refused").length;
  return [
    "每週檢查發現下列連結打不開。請在 CMS 修正後重新發布；下次檢查沒有失效連結時，這個 issue 會自動關閉。",
    "",
    ...broken.flatMap(({ url, reason }) => [`- <${url}>（${reason}）`, ...[...links.get(url)!].map((page) => `  - 出現在 <${page}>`)]),
    "",
    `共檢查 ${results.size} 個連結，其中 ${refused} 個網站拒絕自動檢查，無法判斷。`,
    "",
  ].join("\n");
}
