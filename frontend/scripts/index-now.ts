// Usage: node scripts/index-now.ts [out dir]
// Adds the site's IndexNow key file to the build and prints the request that
// tells search engines which pages differ from the live site, or nothing when
// none do. deploy.yml sends it once the build is live.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { changedUrls, indexNowKey, indexNowRequest } from "../src/tooling/index-now.ts";

const out = process.argv[2] ?? join(import.meta.dirname, "..", "out");
const { SITE_ORIGIN, BASE_PATH = "" } = process.env;
if (!SITE_ORIGIN) throw new Error("SITE_ORIGIN is required");
const siteUrl = `${SITE_ORIGIN}${BASE_PATH}/`;

const key = indexNowKey(siteUrl);
writeFileSync(join(out, `${key}.txt`), key);

// The query string bypasses cached copies.
const live = await fetch(`${siteUrl}sitemap.xml?indexnow=${Date.now()}`, { signal: AbortSignal.timeout(20_000) });
if (!live.ok && live.status !== 404) throw new Error(`the live sitemap answered ${live.status}`);
const previous = live.ok ? await live.text() : "";
// A CDN's challenge page would make every page look new.
if (live.ok && !previous.includes("<urlset")) throw new Error("the live sitemap is not a sitemap");
const urls = changedUrls(previous, readFileSync(join(out, "sitemap.xml"), "utf8"));
if (urls.length > 0) console.log(JSON.stringify(indexNowRequest(siteUrl, urls)));
