import type { PublishedArticle, SiteContent, Taxon } from "./model.ts";
import { inTopic, postPath, published } from "./queries.ts";
import { excerptOf } from "./card.ts";
import { feedHtml } from "./feed-html.ts";
import { renderMarkdown } from "./markdown.ts";

const LIMIT = 20;

/** What a feed covers: the whole site or one topic. */
export interface Channel {
  title: string;
  description: string;
  /** The site path of the page the feed follows. */
  page: string;
  /** Newest first. */
  articles: PublishedArticle[];
}

export function siteChannel(content: SiteContent): Channel {
  const { title, description } = content.profile.site;
  return { title, description, page: "/", articles: published(content).slice(0, LIMIT) };
}

export const topicFeedTitle = (topic: Taxon, siteTitle: string): string => `${topic.name} | ${siteTitle}`;

export const topicFeedPath = (topic: Taxon): string => `/topics/${topic.slug}/feed.xml`;

export function topicChannel(content: SiteContent, topic: Taxon): Channel {
  return {
    title: topicFeedTitle(topic, content.profile.site.title),
    description: `${topic.name} 主題的文章`,
    page: `/topics/${topic.slug}/`,
    articles: inTopic(content, topic.slug).slice(0, LIMIT),
  };
}

const guid = (a: PublishedArticle): string => `urn:ulid:${a.docId}`;

const fullText = (a: PublishedArticle, url: (path: string) => string): string =>
  feedHtml(renderMarkdown(a.markdown, url("/").replace(/\/$/, "")), url(postPath(a)));

const escapeXml = (s: string) =>
  // XML 1.0 has no way to write these control characters, and one of them would make the whole feed invalid.
  s.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

/** The channel as RSS 2.0 with the articles' full text; `self` is the feed's own site path and `url` maps a site path to an absolute URL. */
export function buildRss({ title, description, page, articles }: Channel, self: string, url: (path: string) => string): string {
  const items = articles.map((a) => {
    const link = escapeXml(url(postPath(a)));
    return [
      "    <item>",
      `      <title>${escapeXml(a.title)}</title>`,
      `      <link>${link}</link>`,
      `      <guid isPermaLink="false">${escapeXml(guid(a))}</guid>`,
      `      <pubDate>${a.publishedAt.toUTCString()}</pubDate>`,
      `      <description>${escapeXml(excerptOf(a))}</description>`,
      `      <content:encoded>${escapeXml(fullText(a, url))}</content:encoded>`,
      `      <category>${escapeXml(a.topic.name)}</category>`,
      "    </item>",
    ].join("\n");
  });
  // The newest article date, not the build time, keeps the output deterministic.
  const built = articles[0] ? [`    <lastBuildDate>${articles[0].publishedAt.toUTCString()}</lastBuildDate>`] : [];
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">',
    "  <channel>",
    `    <title>${escapeXml(title)}</title>`,
    `    <link>${escapeXml(url(page))}</link>`,
    // RSS requires a channel description, so an empty one falls back to the title.
    `    <description>${escapeXml(description || title)}</description>`,
    `    <atom:link href="${escapeXml(url(self))}" rel="self" type="application/rss+xml"/>`,
    ...built,
    ...items,
    "  </channel>",
    "</rss>",
    "",
  ].join("\n");
}

/** The channel as JSON Feed 1.1 (https://jsonfeed.org/version/1.1), with the same articles, ids and text as the RSS feed. */
export function buildJsonFeed({ title, description, page, articles }: Channel, self: string, url: (path: string) => string, author: string) {
  return {
    version: "https://jsonfeed.org/version/1.1",
    title,
    ...(description && { description }),
    home_page_url: url(page),
    feed_url: url(self),
    language: "zh-Hant",
    authors: [{ name: author, url: url("/about/") }],
    items: articles.map((a) => ({
      id: guid(a),
      url: url(postPath(a)),
      title: a.title,
      summary: excerptOf(a),
      content_html: fullText(a, url),
      date_published: a.publishedAt.toISOString(),
      ...(a.updatedAt && { date_modified: a.updatedAt.toISOString() }),
      tags: [a.topic, ...a.tags].map((t) => t.name),
    })),
  };
}
