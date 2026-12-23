// Usage: node scripts/index-now.ts [out dir]
// Adds the site's IndexNow key file to the build and prints the request that
// tells search engines which pages differ from the live site, or nothing when
// none do. deploy.yml sends it once the build is live.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { changedUrls, indexNowRequest } from "../src/content/index-now.ts";

const out = process.argv[2] ?? join(import.meta.dirname, "..", "out");
const { SITE_ORIGIN, BASE_PATH = "" } = process.env;
if (!SITE_ORIGIN) throw new Error("SITE_ORIGIN is required");
const siteUrl = `${SITE_ORIGIN}${BASE_PATH}/`;

// The query string bypasses cached copies.
const live = await fetch(`${siteUrl}sitemap.xml?indexnow=${Date.now()}`, { signal: AbortSignal.timeout(20_000) });
if (!live.ok && live.status !== 404) throw new Error(`the live sitemap answered ${live.status}`);
const urls = changedUrls(live.ok ? await live.text() : "", readFileSync(join(out, "sitemap.xml"), "utf8"));
const request = indexNowRequest(siteUrl, urls);
writeFileSync(join(out, `${request.key}.txt`), request.key);
if (urls.length > 0) console.log(JSON.stringify(request));
