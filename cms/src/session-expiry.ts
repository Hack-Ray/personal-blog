import type { SignInMethod } from "./api.ts";

const WARN_MS = 30 * 60 * 1000;
export const CHECK_INTERVAL_MS = 60 * 1000;

const clock = new Intl.DateTimeFormat("zh-TW", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });

/** Whether to warn now, `now` being Date.now(): the session has WARN_MS or less left, or its end has just passed. */
export function endsSoon(expiresAt: string | null, now: number): boolean {
  return expiresAt !== null && Date.parse(expiresAt) - now <= WARN_MS;
}

export function expiryNotice(expiresAt: string, method: SignInMethod): string {
  const notice = `登入將在 ${clock.format(new Date(expiresAt))} 過期`;
  // Cloudflare Access cannot renew its session from within the page.
  return method === "cloudflare" ? `${notice}。已儲存的修改會保留，請在那之後重新載入頁面並再次登入。` : notice;
}
