import assert from "node:assert/strict";
import { test } from "node:test";
import { backupItem, deployItem, tokenItem } from "./system-status.ts";

const now = new Date("2026-12-23T12:00:00Z");
const backup = { known: true, at: "2026-12-23T03:30:00Z", late: false, error: null };

test("a backup is worth a warning when it is late, missing or unreadable, but not when the host keeps it", () => {
  assert.equal(backupItem(backup).warning, "");
  assert.match(backupItem(backup).value, /2026/);
  assert.equal(backupItem({ ...backup, late: true }).warning, "太久沒有備份");
  assert.equal(backupItem({ ...backup, at: null, late: true }).warning, "沒有備份");
  assert.equal(backupItem({ known: false, at: null, late: false, error: "AccessDenied" }).warning, "讀不到（AccessDenied）");
  assert.deepEqual(backupItem({ known: false, at: null, late: false, error: null }), { label: "上次備份", value: "由主機備份，CMS 看不到", warning: "" });
});

test("the live update stays shown while a newer one runs or after it fails", () => {
  const live_from = "2026-12-20T03:30:00Z";
  assert.equal(deployItem({ live_from: null, latest: null }).value, "還沒有");
  assert.equal(deployItem({ live_from, latest: "deployed" }).warning, "");
  assert.match(deployItem({ live_from, latest: "building" }).value, /2026.*（新的更新進行中）$/);
  const failed = deployItem({ live_from, latest: "failed" });
  assert.match(failed.value, /2026/);
  assert.equal(failed.warning, "最近一次：建置或部署失敗");
  assert.equal(deployItem({ live_from, latest: "superseded" }).warning, "");
});

test("a token warns within a month of its expiry; a GitHub App has none", () => {
  const token = { configured: true, app: false, expires_at: "2027-06-01T00:00:00Z" };
  assert.equal(tokenItem(token, now).warning, "");
  assert.equal(tokenItem({ ...token, expires_at: "2027-01-10T00:00:00Z" }, now).warning, "快到期了");
  assert.equal(tokenItem({ ...token, expires_at: "2026-12-23T11:00:00Z" }, now).warning, "已過期");
  assert.equal(tokenItem({ ...token, expires_at: null }, now).value, "沒有到期日");
  assert.equal(tokenItem({ configured: false, app: true, expires_at: null }, now).value, "GitHub App，自動更新");
  assert.equal(tokenItem({ configured: false, app: false, expires_at: null }, now).value, "未設定");
});
