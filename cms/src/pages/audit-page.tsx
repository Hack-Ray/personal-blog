import { useCallback, useEffect, useState } from "react";
import { api, errorMessage, type AuditEntry } from "../api.ts";
import { describe, outcome } from "./audit.ts";
import { useRetryAfterSignIn } from "../retry.ts";

const time = new Intl.DateTimeFormat("zh-TW", { dateStyle: "short", timeStyle: "medium" });
const at = (iso: string) => time.format(new Date(iso));

export function AuditPage() {
  const [audit, setAudit] = useState<{ since: string; entries: AuditEntry[] }>();
  const [titles, setTitles] = useState(new Map<string, string>());
  const [error, setError] = useState("");
  const load = useCallback(() => {
    setError("");
    api.audit().then(setAudit, (e) => setError(errorMessage(e)));
    // Without the titles the rows show article ids.
    api.list().then((all) => setTitles(new Map(all.map((a) => [a.doc_id, a.title || "（無標題）"]))), () => {});
  }, []);
  useEffect(load, [load]);
  useRetryAfterSignIn(error !== "", load);
  return (
    <>
      <div className="toolbar">
        <a href="#/">← 文章列表</a>
        <h1>操作紀錄</h1>
      </div>
      {error && <p className="banner">{error}</p>}
      {!audit && !error && <p>載入中…</p>}
      {audit && (
        <>
          <p className="hint">
            CMS 從 {at(audit.since)} 啟動後收到的修改與登入，保留最近 200 筆；被拒絕的請求、登入失敗與登出另外保留 200 筆。重新啟動或部署後會重新開始，更早的紀錄在 log 裡，查法見 docs/cms-deployment.md 的「查稽核紀錄」。
          </p>
          <table className="card-table audit-table">
            <thead>
              <tr>
                <th>操作</th>
                <th>時間</th>
                <th>結果</th>
                <th>來源</th>
              </tr>
            </thead>
            <tbody>
              {audit.entries.map((e) => {
                const { action, target } = describe(e, titles);
                const { text, ok } = outcome(e.status);
                return (
                  <tr key={`${e.first_at} ${e.method} ${e.path}`}>
                    <td>
                      {action}
                      {target && `：${target}`}
                      {e.count > 1 && `（${e.count} 次）`}
                    </td>
                    <td data-label="時間">{time.formatRange(new Date(e.first_at), new Date(e.last_at))}</td>
                    <td data-label="結果" className={ok ? undefined : "audit-failed"}>
                      {text}
                    </td>
                    <td data-label="來源" className="audit-detail">
                      {[e.user, e.client].filter(Boolean).join("，")}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {audit.entries.length === 0 && <p className="hint">還沒有紀錄。</p>}
        </>
      )}
    </>
  );
}
