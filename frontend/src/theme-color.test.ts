import assert from "node:assert/strict";
import { test } from "node:test";
import { themeColors } from "../test-fixtures/theme-colors.ts";
import { THEME_COLOR } from "./theme.ts";

test("the browser bar colours match each theme's page background", () => {
  assert.deepEqual(THEME_COLOR, { light: themeColors().light.bg, dark: themeColors().dark.bg });
});
