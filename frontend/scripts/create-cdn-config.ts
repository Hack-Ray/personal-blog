import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { cacheControl, MUTABLE_CACHE, SECURITY_HEADERS, withCspMeta } from "../src/tooling/cdn-headers.ts";
import { securityTxt } from "../src/tooling/security-txt.ts";

const out = process.argv[2] ?? join(import.meta.dirname, "..", "out");
const basePath = process.env.BASE_PATH ?? "/personal-blog";
const entries: { path: string; headers: Record<string, string> }[] = [];

function visit(dir: string): void {
  for (const name of readdirSync(dir).sort()) {
    const file = join(dir, name);
    if (statSync(file).isDirectory()) { visit(file); continue; }
    const rel = relative(out, file).replaceAll("\\", "/");
    if (rel === "cdn-headers.json") continue;
    const headers: Record<string, string> = { "Cache-Control": cacheControl(rel) };
    if (rel.endsWith(".html")) {
      writeFileSync(file, withCspMeta(readFileSync(file, "utf8")));
      Object.assign(headers, SECURITY_HEADERS);
    }
    const path = `${basePath}/${rel}`;
    entries.push({ path, headers });
    if (rel.endsWith("index.html")) entries.push({ path: path.slice(0, -"index.html".length), headers });
  }
}

const feedbackRepo = process.env.FEEDBACK_REPO;
if (feedbackRepo) {
  mkdirSync(join(out, ".well-known"), { recursive: true });
  writeFileSync(join(out, ".well-known", "security.txt"), securityTxt(feedbackRepo, new Date()));
}
visit(out);
if (!entries.some((e) => e.path.endsWith("/index.html"))) throw new Error("No built index.html; run the Next.js build first");
writeFileSync(join(out, "cdn-headers.json"), JSON.stringify({
  schema_version: 1,
  default_headers: { "Cache-Control": MUTABLE_CACHE },
  entries,
}, null, 2) + "\n");
console.log(`Wrote a CSP meta into every HTML file and CDN response headers for ${entries.length} paths; GitHub Pages does not apply the headers file.`);
