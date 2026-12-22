import { excerptOf } from "./card.ts";
import type { SiteContent } from "./model.ts";
import { postPath, published, seriesList } from "./queries.ts";

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
const linkText = (s: string) => oneLine(s).replace(/[\\[\]]/g, "\\$&");

/** The site's llms.txt (https://llmstxt.org): what the site is and every published article, for AI assistants;
 * `url` maps a site path to an absolute URL. */
export function buildLlmsTxt(content: SiteContent, url: (path: string) => string): string {
  const { site } = content.profile;
  const link = (title: string, path: string, note: string) => `- [${linkText(title)}](${url(path)})${note && `: ${oneLine(note)}`}`;
  const posts = published(content);
  return [
    `# ${oneLine(site.title)}`,
    ...(site.description ? ["", `> ${oneLine(site.description)}`] : []),
    ...(posts.length > 0 ? ["", "## 文章", "", ...posts.map((a) => link(a.title, postPath(a), excerptOf(a)))] : []),
    "",
    "## 網站",
    "",
    link("關於作者", "/about/", ""),
    link("主題", "/topics/", ""),
    link("標籤", "/tags/", ""),
    ...(seriesList(content).length > 0 ? [link("系列", "/series/", "")] : []),
    link("RSS", "/feed.xml", ""),
    link("Sitemap", "/sitemap.xml", ""),
    "",
  ].join("\n");
}
