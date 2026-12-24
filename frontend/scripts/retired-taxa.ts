// Usage: SITE_DATA_DIR=<content repo> SITE_ORIGIN=https://<domain> node scripts/retired-taxa.ts > redirects.csv
// Lists the topic, tag and series pages that earlier releases had and the
// current one does not, as a Cloudflare Bulk Redirects CSV (docs/site-domain.md).
// Needs the content repo's full git history; reads it and changes nothing.
import { execFileSync } from "node:child_process";
import { loadSiteContent, SITE_DATA_DIR } from "../src/content/load.ts";
import { parseArticleFile } from "../src/content/parse.ts";
import { retiredPages, taxaOf } from "../src/tooling/retired-taxa.ts";

const { SITE_ORIGIN, BASE_PATH = "" } = process.env;
if (!SITE_ORIGIN) throw new Error("SITE_ORIGIN is required, such as https://blog.example.com");

const git = (...args: string[]) => execFileSync("git", ["-C", SITE_DATA_DIR, ...args], { encoding: "utf8", maxBuffer: 1 << 30 });
if (git("rev-parse", "--is-shallow-repository").trim() === "true") throw new Error("the content repo is a shallow clone; run git fetch --unshallow first");

// ":<old mode> <new mode> <old blob> <new blob> <status>\t<path>" for every article file a commit added or changed.
const blobs = new Set(
  [...git("log", "--format=", "--raw", "--no-abbrev", "--no-renames", "--diff-filter=AM", "--", "articles").matchAll(/^:\S+ \S+ \S+ (\S+) /gm)].map((m) => m[1]!),
);
const versions = [...blobs].map((blob) => taxaOf(parseArticleFile(JSON.parse(git("cat-file", "blob", blob)), blob)));

const pages = retiredPages(loadSiteContent(), versions);
const url = (path: string) => `${SITE_ORIGIN}${BASE_PATH}${path}`;
// Cloudflare matches the source exactly, so each page has a row with and one without its last slash.
for (const { path, target } of pages) for (const source of [path, path.slice(0, -1)]) console.log(`${url(source)},${url(target)},301`);
for (const { path, target } of pages.filter((p) => p.guessed)) console.error(`no article shows where ${path} went; it leads to ${target}`);
console.error(`${pages.length} retired pages from ${versions.length} article versions`);
