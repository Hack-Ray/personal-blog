import assert from "node:assert/strict";
import { test } from "node:test";
import { securityTxt } from "./security-txt.ts";

test("security.txt has a contact link and expires within a year", () => {
  const now = new Date("2026-03-31T08:00:00.123Z");
  const text = securityTxt("example/blog", now);
  assert.match(text, /^Contact: https:\/\/github\.com\/example\/blog\/security\/policy$/m);
  const expires = /^Expires: (\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ)$/m.exec(text)?.[1];
  assert.ok(expires, text);
  const days = (Date.parse(expires) - now.getTime()) / 86_400_000;
  assert.ok(days > 300 && days < 365, `${days} days`);
});
