import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8");
const steps = new Map([...css.matchAll(/--(step-\d+): clamp\(([\d.]+)rem, ([\d.]+)rem \+ ([\d.]+)vw, ([\d.]+)rem\);/g)].map((m) => [m[1]!, m.slice(2).map(Number)]));

const px = (step: string, viewport: number) => {
  const [min, base, vw, max] = steps.get(step)!;
  return Math.round(Math.min(max! * 16, Math.max(min! * 16, base! * 16 + (vw! * viewport) / 100)) * 100) / 100;
};

test("headings, article titles and the site title read their size from the type scale", () => {
  const size = (selector: string) => new RegExp(`(?:^|\\n)${selector} \\{[^}]*font-size: var\\(--(step-\\d+)\\)`).exec(css)?.[1];
  assert.deepEqual([size("\\.article-header h1"), size("\\.site-title"), size("h1"), size("h2"), size("h3")], ["step-5", "step-4", "step-3", "step-2", "step-1"]);
});

test("phones keep the 28/28/24/20/17.6px sizes and wide screens reach 40/32/32/24/19.2px", () => {
  const at = (viewport: number) => ["step-5", "step-4", "step-3", "step-2", "step-1"].map((s) => px(s, viewport));
  assert.deepEqual(at(390), [28, 28, 24, 20, 17.6]);
  assert.deepEqual(at(480), [28, 28, 24, 20, 17.6]);
  assert.deepEqual(at(1280), [40, 32, 32, 24, 19.2]);
});
