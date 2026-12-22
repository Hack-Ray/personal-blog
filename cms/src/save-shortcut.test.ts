import assert from "node:assert/strict";
import { test } from "node:test";
import { isSaveShortcut } from "./save-shortcut.ts";

const keys = (key: string, held: Partial<Record<"ctrlKey" | "metaKey" | "shiftKey" | "altKey", true>> = {}) => ({
  key, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...held,
});

test("Ctrl+S and ⌘+S save, also with Caps Lock on", () => {
  for (const e of [keys("s", { ctrlKey: true }), keys("s", { metaKey: true }), keys("S", { ctrlKey: true })]) assert.ok(isSaveShortcut(e));
});

test("typing s, other shortcuts and AltGr characters do not save", () => {
  for (const e of [
    keys("s"),
    keys("a", { ctrlKey: true }),
    keys("S", { ctrlKey: true, shiftKey: true }),
    keys("ś", { ctrlKey: true, altKey: true }),
    keys("s", { ctrlKey: true, altKey: true }),
  ]) assert.ok(!isSaveShortcut(e), JSON.stringify(e));
});
