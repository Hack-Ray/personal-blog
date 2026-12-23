import assert from "node:assert/strict";
import { test } from "node:test";
import { endsSoon, expiryNotice } from "./session-expiry.ts";

const now = Date.parse("2027-01-01T00:00:00Z");
const inMinutes = (minutes: number) => new Date(now + minutes * 60_000).toISOString();

test("warns from 30 minutes before the end, and not without an end", () => {
  assert.equal(endsSoon(null, now), false);
  assert.equal(endsSoon(inMinutes(31), now), false);
  assert.equal(endsSoon(inMinutes(30), now), true);
  assert.equal(endsSoon(inMinutes(1), now), true);
  assert.equal(endsSoon(inMinutes(-1), now), true);
});

test("the notice has the local time, and Cloudflare Access gets instructions", () => {
  const at = new Date(2027, 0, 1, 0, 5).toISOString(); // local time
  assert.equal(expiryNotice(at, "password"), "登入將在 00:05 過期");
  assert.match(expiryNotice(at, "cloudflare"), /^登入將在 00:05 過期。.*已儲存的修改會保留.*重新載入/);
});
