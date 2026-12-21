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
