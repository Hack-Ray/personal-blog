// Usage: visual-diff.ts <out/ before> <out/ after> <report dir>
// Screenshots pages of two builds of the sample site and reports the ones that look different, for a person to judge.
// Both are drawn in the same browser on the same machine, so there are no stored screenshots to keep up to date.
// Prints a Markdown summary; differences are not an error.
import { existsSync, mkdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { type Browser, chromium } from "@playwright/test";
import sharp from "sharp";
import { type Bitmap, pixelDiff } from "../src/tooling/pixel-diff.ts";
import { basePath, loadBudget } from "./quality-budget.ts";

const [before, after, report] = process.argv.slice(2).map((p) => resolve(p));
if (!before || !after || !report) throw new Error("usage: visual-diff.ts <out before> <out after> <report dir>");

const PAGES = [
  ...loadBudget().pages,
  { name: "syntax", path: "posts/nextjs-static-export/" },
  { name: "archive", path: "archive/" },
  { name: "topic", path: "topics/backend/" },
  { name: "series", path: "series/build-a-cms/" },
  { name: "404", path: "404.html" },
];
const WIDTHS = { phone: 390, desktop: 1280 };
const THEMES = ["light", "dark"] as const;
const ORIGIN = "http://site.test";

function fileFor(out: string, pathname: string): string | undefined {
  const path = join(out, decodeURIComponent(pathname).slice(basePath.length));
  const file = existsSync(path) && statSync(path).isDirectory() ? join(path, "index.html") : path;
  return path.startsWith(out) && existsSync(file) ? file : undefined;
}

/** Full-page screenshots by "<page>-<width>-<theme>"; a page the build does not have is left out. */
async function screenshots(browser: Browser, out: string): Promise<Map<string, Buffer>> {
  const shots = new Map<string, Buffer>();
  for (const [device, width] of Object.entries(WIDTHS)) {
    for (const theme of THEMES) {
      const context = await browser.newContext({ viewport: { width, height: 844 }, colorScheme: theme, reducedMotion: "reduce" });
      // The build is served from disk, and other sites (giscus) are left out.
      await context.route("**/*", (route) => {
        const url = new URL(route.request().url());
        const file = url.origin === ORIGIN ? fileFor(out, url.pathname) : undefined;
        return file ? route.fulfill({ path: file }) : route.abort();
      });
      const page = await context.newPage();
      for (const { name, path } of PAGES) {
        const url = new URL(`${basePath}/${path}`, ORIGIN);
        if (!fileFor(out, url.pathname)) continue;
        await page.goto(url.href, { waitUntil: "networkidle" });
        await page.evaluate(async () => {
          for (const img of document.images) img.loading = "eager";
          await Promise.all([...document.images].map((img) => img.decode().catch(() => undefined)));
        });
        shots.set(`${name}-${device}-${theme}`, await page.screenshot({ fullPage: true, animations: "disabled", caret: "hide" }));
      }
      await context.close();
    }
  }
  return shots;
}

async function bitmap(png: Buffer): Promise<Bitmap> {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data };
}

/** Before, after, and after with the differing pixels in red, side by side. */
async function writeComparison(file: string, a: Buffer, b: Buffer, diff: ReturnType<typeof pixelDiff>): Promise<void> {
  const { width, height, mask } = diff;
  const red = Buffer.alloc(width * height * 4);
  mask.forEach((m, i) => m && red.set([255, 0, 0, 160], i * 4));
  const gap = 20;
  await sharp({ create: { width: width * 3 + gap * 2, height, channels: 3, background: "#888" } })
    .composite([
      { input: a, left: 0, top: 0 },
      { input: b, left: width + gap, top: 0 },
      { input: b, left: (width + gap) * 2, top: 0 },
      { input: red, raw: { width, height, channels: 4 }, left: (width + gap) * 2, top: 0 },
    ])
    .png()
    .toFile(file);
}

const browser = await chromium.launch();
const [old, now] = await Promise.all([screenshots(browser, before), screenshots(browser, after)]);
await browser.close();
if (now.size === 0) throw new Error(`no pages found in ${after}`);

mkdirSync(report, { recursive: true });
const rows: string[] = [];
for (const name of new Set([...old.keys(), ...now.keys()])) {
  const a = old.get(name);
  const b = now.get(name);
  if (!a || !b) {
    rows.push(`| ${name} | ${b ? "新頁面" : "頁面不見了"} |`);
    continue;
  }
  if (a.equals(b)) continue;
  const diff = pixelDiff(await bitmap(a), await bitmap(b));
  if (diff.changed === 0) continue;
  await writeComparison(join(report, `${name}.png`), a, b, diff);
  const percent = (diff.changed / diff.mask.length) * 100;
  rows.push(`| ${name} | ${percent < 0.01 ? "不到 0.01" : percent.toFixed(2)}% |`);
}

console.log(`## 版面差異\n`);
console.log(`比對 ${now.size} 張截圖（範例內容，手機與桌面、淺色與深色），${rows.length} 張不同。\n`);
if (rows.length > 0) {
  console.log(`對照圖在 artifact \`visual-diff\`：左邊是修改前，中間是修改後，右邊把不同的地方標成紅色。\n`);
  console.log(["| 截圖 | 不同的像素 |", "| --- | --- |", ...rows].join("\n"));
}
