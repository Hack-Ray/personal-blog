import { createHash } from "node:crypto";

// Past this the search engines find the rest through the sitemap. IndexNow itself allows 10,000 URLs, but the request
// passes through an environment variable in deploy.yml, which Linux limits to 128 KB.
const MAX_URLS = 500;

/** The site's IndexNow key. It is no secret, since the site serves it as a file, so it needs no setting of its own. */
export const indexNowKey = (siteUrl: string): string => createHash("sha256").update(`indexnow:${siteUrl}`).digest("hex").slice(0, 32);

function lastModified(sitemap: string): Map<string, string> {
  const entries = [...sitemap.matchAll(/<url>(.*?)<\/url>/gs)].map((m) => m[1]!);
  const field = (entry: string, name: string) => entry.match(new RegExp(`<${name}>(.*?)</${name}>`, "s"))?.[1]?.trim() ?? "";
  return new Map(entries.map((e) => [field(e, "loc"), field(e, "lastmod")]));
}

/** The URLs that are new, have another lastmod or are gone in `next`, both being sitemap.xml files. */
export function changedUrls(previous: string, next: string): string[] {
  const before = lastModified(previous);
  const after = lastModified(next);
  return [
    ...[...after].filter(([url, date]) => before.get(url) !== date).map(([url]) => url),
    ...[...before.keys()].filter((url) => !after.has(url)),
  ];
}

/** The IndexNow request for these URLs (https://www.indexnow.org/documentation); `siteUrl` ends with "/". */
export function indexNowRequest(siteUrl: string, urls: string[]) {
  const key = indexNowKey(siteUrl);
  return { host: new URL(siteUrl).host, key, keyLocation: `${siteUrl}${key}.txt`, urlList: urls.slice(0, MAX_URLS) };
}
