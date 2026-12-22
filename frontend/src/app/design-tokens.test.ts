import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const css = readFileSync(new URL("./globals.css", import.meta.url), "utf8");
const scale = new Map([...css.matchAll(/--space-(\d+): (\d+)px;/g)].map((m) => [m[2]!, m[1]!]));

test("the spacing scale runs from 4px to 64px", () => {
  assert.deepEqual([...scale.keys()], ["4", "8", "12", "16", "24", "32", "48", "64"]);
});

test("margins, paddings and gaps use the spacing scale instead of its raw px values", () => {
  const raw = [...css.matchAll(/^\s*((?:margin|padding|gap|row-gap|column-gap)[\w-]*):([^;]+);/gm)].flatMap((m) =>
    [...m[2]!.matchAll(/(?<![\w.-])(\d+)px\b/g)].filter((px) => scale.has(px[1]!)).map((px) => `${m[1]}: ${px[0]} -> var(--space-${scale.get(px[1]!)})`),
  );
  assert.deepEqual(raw, []);
});

test("radii and shadows use their tokens instead of the raw values", () => {
  const tokens = new Map([...css.matchAll(/--((?:radius|shadow)[\w-]*): ([^;]+);/g)].map((m) => [m[2]!, m[1]!]));
  assert.ok(tokens.size >= 6, "radius and shadow tokens are defined");
  const raw = [...css.matchAll(/^\s*(border-radius|box-shadow): ([^;]+);/gm)].filter((m) => tokens.has(m[2]!)).map((m) => `${m[1]}: ${m[2]} -> var(--${tokens.get(m[2]!)})`);
  assert.deepEqual(raw, []);
});

test("body text names a Traditional Chinese face for macOS, Windows and Linux before the generic fallback", () => {
  const stack = /\nbody \{[^}]*font-family: ([^;]+);/.exec(css)![1]!.split(",").map((f) => f.trim().replace(/"/g, ""));
  const generic = stack.indexOf("sans-serif");
  for (const face of ["PingFang TC", "Microsoft JhengHei", "Noto Sans CJK TC"]) {
    assert.ok(stack.indexOf(face) > 0 && stack.indexOf(face) < generic, `${face} in ${stack.join(", ")}`);
  }
  assert.equal(stack[0], "system-ui", "Latin text keeps the system UI font");
});
