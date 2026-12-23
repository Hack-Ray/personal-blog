import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");

/** The colour variables of globals.css, per theme. */
export function themeColors(): Record<"light" | "dark", Record<string, string>> {
  const pairs = [...css.split("}")[0]!.matchAll(/--([\w-]+): light-dark\((#\w{6}), (#\w{6})\);/g)];
  return {
    light: Object.fromEntries(pairs.map((m) => [m[1]!, m[2]!])),
    dark: Object.fromEntries(pairs.map((m) => [m[1]!, m[3]!])),
  };
}
