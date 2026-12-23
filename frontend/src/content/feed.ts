import type { SiteContent } from "./model.ts";
import { postPath, published } from "./queries.ts";
import { excerptOf } from "./card.ts";
import { feedHtml } from "./feed-html.ts";
import { renderMarkdown } from "./markdown.ts";

const LIMIT = 20;

const escapeXml = (s: string) =>
  // XML 1.0 has no way to write these control characters, and one of them would make the whole feed invalid.
  s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** RSS 2.0 feed of the newest published articles with their full text; `url` maps a site path to an absolute URL. */
export function buildFeed(content: SiteContent, url: (path: string) => string): string {
  const posts = published(content).slice(0, LIMIT);
  const { site } = content.profile;
  const base = url("/").replace(/\/$/, "");
  const items = posts.map((a) => {
    const page = url(postPath(a));
    const link = escapeXml(page);
    return [
      "    <item>",
      `      <title>${escapeXml(a.title)}</title>`,
      `      <link>${link}</link>`,
      `      <guid isPermaLink="false">urn:ulid:${escapeXml(a.docId)}</guid>`,
      `      <pubDate>${a.publishedAt.toUTCString()}</pubDate>`,
      `      <description>${escapeXml(excerptOf(a))}</description>`,
      `      <content:encoded>${escapeXml(feedHtml(renderMarkdown(a.markdown, base), page))}</content:encoded>`,
      `      <category>${escapeXml(a.topic.name)}</category>`,
      "    </item>",
    ].join("\n");
  });
  // The newest article date, not the build time, keeps the output deterministic.
  const built = posts[0] ? [`    <lastBuildDate>${posts[0].publishedAt.toUTCString()}</lastBuildDate>`] : [];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">',
    "  <channel>",
    `    <title>${escapeXml(site.title)}</title>`,
    `    <link>${escapeXml(url("/"))}</link>`,
    // RSS requires a channel description, so an empty one falls back to the title.
    `    <description>${escapeXml(site.description || site.title)}</description>`,
    `    <atom:link href="${escapeXml(url("/feed.xml"))}" rel="self" type="application/rss+xml"/>`,
    ...built,
    ...items,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}
