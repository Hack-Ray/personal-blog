import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

// The behaviour is tested on the site (frontend/src/content/reading.test.ts).
for (const file of ["plain-text.ts", "reading.ts"]) {
  test(`the copy matches the site's ${file} apart from its header comment`, () => {
    const code = (path: string) =>
      readFileSync(new URL(path, import.meta.url), "utf8").replace(/^\/\/ Copy of .*\n\n/m, "");
    assert.equal(code(`./${file}`), code(`../../../frontend/src/content/${file}`));
  });
}
