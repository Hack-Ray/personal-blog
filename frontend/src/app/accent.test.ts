import assert from "node:assert/strict";
import { test } from "node:test";
import { themeColors } from "../../test-fixtures/theme-colors.ts";

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};

test("text on the accent colours meets WCAG AA in both themes", () => {
  for (const [theme, v] of Object.entries(themeColors())) {
    const pairs = { "accent on bg": [v.accent, v.bg], "accent on accent-soft": [v.accent, v["accent-soft"]], "fg on accent-soft": [v.fg, v["accent-soft"]], "link on accent-soft": [v.link, v["accent-soft"]], "muted on accent-soft": [v.muted, v["accent-soft"]] };
    for (const [name, [a, b]] of Object.entries(pairs)) assert.ok(a && b, `${theme}: ${name} is not defined`);
    const low = Object.entries(pairs).filter(([, [a, b]]) => contrast(a!, b!) < 4.5).map(([name, [a, b]]) => `${name} ${contrast(a!, b!).toFixed(2)}`);
    assert.deepEqual(low, [], `${theme} pairs under 4.5:1`);
  }
});
