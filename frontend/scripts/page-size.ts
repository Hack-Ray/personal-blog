// What the pages in quality-budget.json and the search index weigh in a build, for check-budget.ts and compare-builds.ts.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { basePath } from "./quality-budget.ts";

export interface Size {
  bytes: number;
  gzip: number;
  images?: number;
}

export const kb = (n: number) => `${(n / 1024).toFixed(1)} KB`;

const ASSET = /<(?:script|link)\b[^>]*?\s(?:src|href)="([^"]+\.(?:js|css))"/g;
const IMAGE = /<picture\b[\s\S]*?<\/picture>|<img\b[^>]*>/g;

/** The build file a site URL is served from, or undefined for another site's URL. */
const fileOf = (out: string, url: string) =>
  url.startsWith(`${basePath}/`) ? join(out, decodeURIComponent(url.slice(basePath.length))) : undefined;

/** One file per image: the largest in its srcset, whose first <source> browsers prefer, or its src without one. */
function imageBytes(out: string, html: string): number {
  const files = new Map<string, number>();
  for (const [tag] of html.matchAll(IMAGE)) {
    const srcset = /\ssrcset="([^"]*)"/i.exec(tag)?.[1];
    const urls = srcset ? srcset.split(",").map((c) => c.trim().split(/\s/)[0]!) : [/\ssrc="([^"]*)"/.exec(tag)?.[1] ?? ""];
    const candidates = urls.map((url) => fileOf(out, url)).filter((f) => f !== undefined);
    const [largest] = candidates.map((f) => [f, statSync(f).size] as const).sort((a, b) => b[1] - a[1]);
    if (largest) files.set(...largest);
  }
  return [...files.values()].reduce((n, size) => n + size, 0);
}

function weigh(files: string[]): Size {
  const buffers = files.map((f) => readFileSync(f));
  return {
    bytes: buffers.reduce((n, b) => n + b.length, 0),
    gzip: buffers.reduce((n, b) => n + gzipSync(b).length, 0),
  };
}

/** A page's HTML with the JS and CSS it references, and its images; undefined when the build does not have the page. */
export function pageSize(out: string, path: string): Size | undefined {
  const file = join(out, path.split("?")[0]!, "index.html");
  if (!existsSync(file)) return undefined;
  const html = readFileSync(file, "utf8");
  const assets = new Set([...html.matchAll(ASSET)].map(([, url]) => fileOf(out, url!)).filter((f) => f !== undefined));
  return { ...weigh([file, ...assets]), images: imageBytes(out, html) };
}

/** Everything a full-text search downloads. */
export function searchIndexSize(out: string): Size {
  const chunks = readdirSync(join(out, "search-data"), { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".json"));
  return weigh([join(out, "search-metadata.json"), ...chunks.map((f) => join(out, "search-data", f))]);
}
