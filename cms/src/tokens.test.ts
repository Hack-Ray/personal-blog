import assert from "node:assert/strict";
import { globSync, readFileSync } from "node:fs";
import { test } from "node:test";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const siteStyles = globSync("../../frontend/src/app/**/*.css", { cwd: import.meta.dirname }).map(read);
const tokensIn = (css: string) => [...css.matchAll(/^ {2}(--[\w-]+): (.+);$/gm)].map(([, name, value]) => [name, value] as const);

test("the CMS's design tokens have the site's values", () => {
  const site = new Map(siteStyles.flatMap((css) => tokensIn(/^:root \{\n[^}]*\}/m.exec(css)?.[0] ?? "")));
  const copied = tokensIn(read("./tokens.css"));
  assert.ok(copied.length > 0);
  for (const [name, value] of copied) assert.equal(value, site.get(name), name);
});
