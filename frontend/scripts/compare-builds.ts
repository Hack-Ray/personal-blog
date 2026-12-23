// Usage: compare-builds.ts <out/ before> <out/ after> <Lighthouse reports before> <Lighthouse reports after>
// Prints a Markdown summary of what a pull request changes in page weight and Lighthouse scores, for a person to judge.
// The reports are the ones lighthouse.ts writes; both sets must come from the same machine to be comparable.
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { kb, pageSize, type Size, searchIndexSize } from "./page-size.ts";
import { type Category, loadBudget } from "./quality-budget.ts";

const [before, after, reportsBefore, reportsAfter] = process.argv.slice(2).map((p) => resolve(p));
if (!before || !after || !reportsBefore || !reportsAfter) {
  throw new Error("usage: compare-builds.ts <out before> <out after> <reports before> <reports after>");
}

const signed = (n: number, text: string) => (n > 0 ? `+${text}` : text);

/** "10.0 KB → 11.0 KB (+1.0 KB)", or one size when they are equal. */
function change(a: number | undefined, b: number | undefined): string {
  if (a === undefined || b === undefined) return b === undefined ? "–" : `${kb(b)}（新）`;
  if (a === b) return kb(b);
  // A difference that rounds to 0.0 KB is still a difference, so it is in bytes.
  const by = Math.abs(b - a) < 1024 ? `${b - a} B` : kb(b - a);
  return `${kb(a)} → ${kb(b)}（${signed(b - a, by)}）`;
}

const sizeRow = (name: string, a: Size | undefined, b: Size | undefined) =>
  `| ${name} | ${change(a?.gzip, b?.gzip)} | ${change(a?.bytes, b?.bytes)} | ${change(a?.images, b?.images)} |`;

const CATEGORIES: [Category, string][] = [
  ["performance", "效能"],
  ["accessibility", "無障礙"],
  ["best-practices", "最佳做法"],
  ["seo", "SEO"],
];

function scores(dir: string, page: string): Record<Category, number> | undefined {
  const file = join(dir, `${page}.json`);
  if (!existsSync(file)) return undefined;
  const { categories } = JSON.parse(readFileSync(file, "utf8")) as { categories: Record<Category, { score: number | null }> };
  return Object.fromEntries(CATEGORIES.map(([c]) => [c, Math.round((categories[c].score ?? 0) * 100)])) as Record<Category, number>;
}

function scoreRow(page: string): string {
  const a = scores(reportsBefore!, page);
  const b = scores(reportsAfter!, page);
  const cells = CATEGORIES.map(([c]) => {
    if (!a || !b) return b ? `${b[c]}` : "–";
    return a[c] === b[c] ? `${b[c]}` : `${a[c]} → ${b[c]}（${signed(b[c] - a[c], `${b[c] - a[c]}`)}）`;
  });
  return `| ${page} | ${cells.join(" | ")} |`;
}

const { pages, lighthouse } = loadBudget();
console.log(`## 頁面大小

| 頁面 | HTML＋JS＋CSS（gzip） | 未壓縮 | 圖片 |
| --- | --- | --- | --- |
${pages.map((p) => sizeRow(p.name, pageSize(before, p.path), pageSize(after, p.path))).join("\n")}
${sizeRow("搜尋索引", searchIndexSize(before), searchIndexSize(after))}

## Lighthouse 分數

| 頁面 | ${CATEGORIES.map(([, label]) => label).join(" | ")} |
| --- | ${CATEGORIES.map(() => "---").join(" | ")} |
${pages.map((p) => scoreRow(p.name)).join("\n")}

都用範例內容在同一台機器上量，箭頭左邊是修改前。Lighthouse 是手機設定，取效能分數居中的一次（共 ${lighthouse.runs} 次）；效能分數每次會差幾分，小的差異不一定是這個 PR 造成的。`);
