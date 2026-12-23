import type { GitHubToken, ReleaseStatus, SystemStatus } from "./api.ts";
import { RELEASE_LABEL } from "./labels.ts";
import { tokenWarning } from "./token-warning.ts";

const time = new Intl.DateTimeFormat("zh-TW", { dateStyle: "short", timeStyle: "short" });
const day = new Intl.DateTimeFormat("zh-TW", { dateStyle: "short" });
const FAILED: ReleaseStatus[] = ["push_failed", "dispatch_failed", "failed"];
const PENDING: ReleaseStatus[] = ["dispatched", "building"];

export interface StatusItem {
  label: string;
  value: string;
  /** What needs the author's attention, or "". */
  warning: string;
}

export function backupItem({ known, at, late, error }: SystemStatus["backup"]): StatusItem {
  const label = "上次備份";
  if (error) return { label, value: "", warning: `讀不到（${error}）` };
  if (!known) return { label, value: "存在 CMS 讀不到的地方", warning: "" };
  if (!at) return { label, value: "", warning: "沒有備份" };
  return { label, value: time.format(new Date(at)), warning: late ? "太久沒有備份" : "" };
}

export function deployItem({ live_from, latest, job_failed }: SystemStatus["deploy"]): StatusItem {
  return {
    label: "上次成功更新網站",
    value: (live_from ? time.format(new Date(live_from)) : "還沒有") + (latest && PENDING.includes(latest) ? "（新的更新進行中）" : ""),
    warning: latest && FAILED.includes(latest) ? `最近一次：${RELEASE_LABEL[latest]}` : job_failed ? "最近一次沒有完成" : "",
  };
}

export function tokenItem({ configured, app, expires_at }: GitHubToken, now: Date): StatusItem {
  const label = "GitHub 憑證";
  if (app) return { label, value: "GitHub App，自動更新", warning: "" };
  if (!configured) return { label, value: "未設定", warning: "" };
  if (!expires_at) return { label, value: "沒有到期日", warning: "" };
  const expired = new Date(expires_at) <= now;
  return { label, value: `${day.format(new Date(expires_at))} 到期`, warning: tokenWarning(expires_at, now) && (expired ? "已過期" : "快到期了") };
}
