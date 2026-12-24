import { useCallback, useEffect, useState } from "react";
import { api, errorMessage } from "../api.ts";
import { useRetryAfterSignIn } from "../retry.ts";
import { type StatusItem, backupItem, deployItem, tokenItem } from "./system-status.ts";

const unreadable = (label: string) => (e: unknown): StatusItem[] => [{ label, value: "", warning: `讀不到（${errorMessage(e)}）` }];

/** Each half appears when its answer arrives, because the token check waits for GitHub. */
export function SystemStatusLine() {
  const [system, setSystem] = useState<StatusItem[]>([]);
  const [token, setToken] = useState<StatusItem[]>([]);
  const load = useCallback(() => {
    void api
      .systemStatus()
      .then((s) => [backupItem(s.backup), deployItem(s.deploy)], unreadable("系統狀態"))
      .then(setSystem);
    void api
      .githubToken()
      .then((t) => [tokenItem(t, new Date())], unreadable("GitHub 憑證"))
      .then(setToken);
  }, []);
  useEffect(load, [load]);
  useRetryAfterSignIn(true, load);
  return (
    <section className="system-status" aria-label="系統概況">
      {[...system, ...token].map(({ label, value, warning }) => (
        <span key={label}>
          {label}：{value}
          {warning && <strong>{value && " "}{warning}</strong>}
        </span>
      ))}
      <a href="#/audit">操作紀錄</a>
    </section>
  );
}
