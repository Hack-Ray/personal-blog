import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { THEME_COLOR } from "./theme.ts";

const css = readFileSync(new URL("./app/globals.css", import.meta.url), "utf8");
const bg = (selector: string) => new RegExp(`${selector.replace(/[[\]()"]/g, "\\$&")} \\{[^}]*--bg: (#\\w{6});`).exec(css)?.[1];

test("the browser bar colours match each theme's page background", () => {
  assert.deepEqual(THEME_COLOR, { light: bg(":root"), dark: bg(':root[data-theme="dark"]') });
});
