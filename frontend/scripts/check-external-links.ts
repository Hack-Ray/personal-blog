// Usage: node scripts/check-external-links.ts <report file>
// Requests every external link of the snapshot in SITE_DATA_DIR and writes the
// broken ones to the report file, which is left empty when there are none.
// Run weekly by external-links.yml, not by a build: another site being down
// must not block a release.
import { writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { brokenLinksReport, classify, externalLinks, type LinkResult } from "../src/content/external-links.ts";
import { loadSiteContent } from "../src/content/load.ts";
import { legacySiteUrls } from "../src/content/site-links.ts";

const CONCURRENCY = 8;
const ATTEMPTS = 3;
const RETRY_MS = Number(process.env.LINK_RETRY_MS ?? 10_000);

const reportFile = process.argv[2];
if (!reportFile) throw new Error("usage: node scripts/check-external-links.ts <report file>");

async function request(url: string): Promise<LinkResult> {
  try {
    const response = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; blog-link-check)" }, signal: AbortSignal.timeout(20_000) });
    await response.body?.cancel();
    return classify(response.status);
  } catch (e) {
    const cause = e instanceof Error && e.cause instanceof Error ? (e.cause as NodeJS.ErrnoException) : undefined;
    const reason = cause?.code ?? cause?.message ?? (e instanceof Error ? e.name : "error");
    // Some sites redirect a visitor without cookies in circles; a browser gets through.
    return { state: reason === "redirect count exceeded" ? "refused" : "broken", reason };
  }
}

async function check(url: string): Promise<LinkResult> {
  let result = await request(url);
  for (let attempt = 1; attempt < ATTEMPTS && result.state === "broken"; attempt++) {
    await sleep(RETRY_MS * attempt);
    result = await request(url);
  }
  return result;
}

const links = externalLinks(loadSiteContent(), legacySiteUrls(process.env.LEGACY_SITE_URLS ?? ""));
const results = new Map<string, LinkResult>();
const queue = [...links.keys()];
await Promise.all(
  Array.from({ length: CONCURRENCY }, async () => {
    for (let url = queue.shift(); url !== undefined; url = queue.shift()) results.set(url, await check(url));
  }),
);
for (const [url, r] of results) if (r.state !== "ok") console.log(`${r.state}: ${url} (${r.reason})`);
console.log(`checked ${results.size} external links`);
writeFileSync(reportFile, brokenLinksReport(links, results));
