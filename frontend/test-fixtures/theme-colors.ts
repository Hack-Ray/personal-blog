import { siteCss } from "./site-css.ts";

/** The colour variables of styles/tokens.css, per theme. */
export function themeColors(): Record<"light" | "dark", Record<string, string>> {
  const pairs = [...siteCss.split("}")[0]!.matchAll(/--([\w-]+): light-dark\((#\w{6}), (#\w{6})\);/g)];
  return {
    light: Object.fromEntries(pairs.map((m) => [m[1]!, m[2]!])),
    dark: Object.fromEntries(pairs.map((m) => [m[1]!, m[3]!])),
  };
}
