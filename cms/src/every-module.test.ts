import { readdirSync } from "node:fs";
import { test } from "node:test";

// Coverage lists only files that a test loads, so without this a module with no tests would not lower the total.
test("every module loads, so that the coverage total counts it", async () => {
  const modules = readdirSync(import.meta.dirname).filter((name) => name.endsWith(".ts") && !name.endsWith(".test.ts"));
  await Promise.all(modules.map((name) => import(`./${name}`)));
});
