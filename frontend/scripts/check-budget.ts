// Usage: node scripts/check-budget.ts [out dir]
// Fails when a page in quality-budget.json loads more bytes than its budget:
// its HTML plus the JS and CSS files that HTML references, raw and gzipped,
// and its images. The search index has a budget of its own.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { basePath, loadBudget } from "./quality-budget.ts";

const out = process.argv[2] ?? join(import.meta.dirname, "..", "out");
const ASSET = /<(?:script|link)\b[^>]*?\s(?:src|href)="([^"]+\.(?:js|css))"/g;
const IMAGE = /<picture\b[\s\S]*?<\/picture>|<img\b[^>]*>/g;

/** The build file a site URL is served from, or undefined for another site's URL. */
const fileOf = (url: string) =>
  url.startsWith(`${basePath}/`) ? join(out, decodeURIComponent(url.slice(basePath.length))) : undefined;

/** One file per image: the largest in its srcset, whose first <source> browsers prefer, or its src without one. */
function imageBytes(html: string): number {
  const files = new Map<string, number>();
  for (const [tag] of html.matchAll(IMAGE)) {
    const srcset = /\ssrcset="([^"]*)"/i.exec(tag)?.[1];
    const urls = srcset ? srcset.split(",").map((c) => c.trim().split(/\s/)[0]!) : [/\ssrc="([^"]*)"/.exec(tag)?.[1] ?? ""];
    const candidates = urls.map(fileOf).filter((f) => f !== undefined);
    const [largest] = candidates.map((f) => [f, statSync(f).size] as const).sort((a, b) => b[1] - a[1]);
    if (largest) files.set(...largest);
  }
  return [...files.values()].reduce((n, size) => n + size, 0);
}

function weigh(files: string[]) {
  const buffers = files.map((f) => readFileSync(f));
  return {
    bytes: buffers.reduce((n, b) => n + b.length, 0),
    gzip: buffers.reduce((n, b) => n + gzipSync(b).length, 0),
  };
}

type Size = { bytes: number; gzip: number; images?: number };
const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;
const rows: string[][] = [["page", "bytes", "budget", "gzip", "budget", "images", "budget", ""]];
let failed = false;

function report(name: string, used: Size, budget: Size) {
  const over = used.bytes > budget.bytes || used.gzip > budget.gzip || (used.images ?? 0) > (budget.images ?? 0);
  failed ||= over;
  const images = used.images === undefined ? ["", ""] : [kb(used.images), kb(budget.images ?? 0)];
  rows.push([name, kb(used.bytes), kb(budget.bytes), kb(used.gzip), kb(budget.gzip), ...images, over ? "OVER" : "ok"]);
}

const budget = loadBudget();
for (const page of budget.pages) {
  const file = join(out, page.path.split("?")[0]!, "index.html");
  if (!existsSync(file)) throw new Error(`${page.name}: ${file} is not in the build`);
  const html = readFileSync(file, "utf8");
  const assets = new Set([...html.matchAll(ASSET)].map(([, url]) => fileOf(url!)).filter((f) => f !== undefined));
  report(page.name, { ...weigh([file, ...assets]), images: imageBytes(html) }, { ...page.size, images: page.images });
}

const chunks = readdirSync(join(out, "search-data"), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".json"));
report(
  "search index",
  weigh([join(out, "search-metadata.json"), ...chunks.map((f) => join(out, "search-data", f))]),
  budget.searchIndex,
);

const widths = rows[0]!.map((_, i) => Math.max(...rows.map((r) => r[i]!.length)));
for (const r of rows) {
  console.log(r.map((c, i) => (i === 0 || i === r.length - 1 ? c.padEnd(widths[i]!) : c.padStart(widths[i]!))).join("  ").trimEnd());
}
if (failed) {
  console.error("Something is over its budget. Cut what it loads, or raise it in quality-budget.json and say why in the PR.");
  process.exit(1);
}
