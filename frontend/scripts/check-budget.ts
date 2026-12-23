// Usage: node scripts/check-budget.ts [out dir]
// Fails when a page in quality-budget.json loads more bytes than its budget:
// its HTML plus the JS and CSS files that HTML references, raw and gzipped,
// and its images. The search index has a budget of its own.
import { join } from "node:path";
import { kb, pageSize, type Size, searchIndexSize } from "./page-size.ts";
import { loadBudget } from "./quality-budget.ts";

const out = process.argv[2] ?? join(import.meta.dirname, "..", "out");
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
  const used = pageSize(out, page.path);
  if (!used) throw new Error(`${page.name}: ${page.path} is not in the build`);
  report(page.name, used, { ...page.size, images: page.images });
}
report("search index", searchIndexSize(out), budget.searchIndex);

const widths = rows[0]!.map((_, i) => Math.max(...rows.map((r) => r[i]!.length)));
for (const r of rows) {
  console.log(r.map((c, i) => (i === 0 || i === r.length - 1 ? c.padEnd(widths[i]!) : c.padStart(widths[i]!))).join("  ").trimEnd());
}
if (failed) {
  console.error("Something is over its budget. Cut what it loads, or raise it in quality-budget.json and say why in the PR.");
  process.exit(1);
}
