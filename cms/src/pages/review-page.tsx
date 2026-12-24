import { useEffect, useState } from "react";
import { pageLink, SyncError, Tile, TopTable } from "./analytics-page.tsx";
import { formatCount } from "./analytics.ts";
import { api, errorMessage, type Review } from "../api.ts";
import { useRetryAfterSignIn } from "../retry.ts";
import { type Period, type Span, bounds, change, isCurrent, periodLabel, periodOf, shift } from "./review.ts";

const SPANS: Record<Span, string> = { month: "每月", quarter: "每季" };
const date = new Intl.DateTimeFormat("zh-TW", { dateStyle: "medium" });

export function ReviewPage() {
  const [period, setPeriod] = useState(() => periodOf("month", new Date()));
  // Shown with the period it belongs to, never under another one's name.
  const [loaded, setLoaded] = useState<{ period: Period; now: Review; before: Review }>();
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  // A new `attempt` asks again for the same period.
  useEffect(() => {
    let stale = false;
    setError("");
    Promise.all([api.review(...bounds(period)), api.review(...bounds(shift(period, -1)))]).then(
      ([now, before]) => !stale && setLoaded({ period, now, before }),
      (e) => !stale && setError(errorMessage(e)),
    );
    return () => void (stale = true);
  }, [period, attempt]);
  useRetryAfterSignIn(error !== "", () => setAttempt((n) => n + 1));
  const current = isCurrent(period, new Date());
  return (
    <div className="analytics">
      <div className="toolbar">
        <a href="#/analytics">← 流量數據</a>
        <h1>寫作回顧</h1>
      </div>
      <div className="analytics-controls">
        <div role="group" className="tabs" aria-label="期間長度">
          {(Object.keys(SPANS) as Span[]).map((span) => (
            <button key={span} type="button" aria-pressed={period.span === span} onClick={() => setPeriod(periodOf(span, new Date()))}>
              {SPANS[span]}
            </button>
          ))}
        </div>
        <div role="group" className="tabs" aria-label="切換期間">
          <button type="button" onClick={() => setPeriod(shift(period, -1))}>
            上一期
          </button>
          <button type="button" disabled={current} onClick={() => setPeriod(shift(period, 1))}>
            下一期
          </button>
        </div>
      </div>
      <h2 role="status">
        {periodLabel(period)}
        {current && "，到今天為止"}
      </h2>
      {error && <p className="banner">{error}</p>}
      {!error && loaded?.period !== period && <p>載入中…</p>}
      {!error && loaded?.period === period && <Report now={loaded.now} before={loaded.before} />}
    </div>
  );
}

function Report({ now, before }: { now: Review; before: Review }) {
  const { sources, top_pages } = now.analytics;
  const pageViews = (r: Review) => (r.analytics.traffic.length > 0 ? r.analytics.traffic_totals.page_views : null);
  const clicks = (r: Review) => (r.analytics.search.length > 0 ? r.analytics.search_totals.clicks : null);
  const configured = (source: "cloudflare" | "search_console") => sources.some((s) => s.source === source && s.configured);
  return (
    <>
      {sources.map((s) => s.configured && s.error && <SyncError key={s.source} status={s} />)}
      <div className="tiles">
        <Compared label="發文數" now={now.articles.length} before={before.articles.length} />
        {configured("cloudflare") && <Compared label="頁面瀏覽" now={pageViews(now)} before={pageViews(before)} />}
        {configured("search_console") && <Compared label="搜尋點擊" now={clicks(now)} before={clicks(before)} />}
      </div>
      <section className="analytics-section">
        <h2>這段期間發布的文章</h2>
        {now.articles.length === 0 ? (
          <p className="hint">沒有發布新文章。</p>
        ) : (
          <ul>
            {now.articles.map((a) => (
              <li key={a.doc_id}>
                <a href={`#/edit/${a.doc_id}`}>{a.title}</a> <span className="hint">{date.format(new Date(a.published_at))}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      {configured("search_console") && <TopTable title="熱門頁面（Google 搜尋）" keyLabel="頁面" items={top_pages} render={pageLink} />}
      <p className="hint note">
        發文數只算第一次發布，不含已刪除的文章。流量與搜尋用「流量數據」頁已經存下的資料，還沒開始累積的期間沒有數字；Google 的資料約晚 2–3 天。
      </p>
    </>
  );
}

/** null means that nothing was stored for that period, which is not the same as 0. */
function Compared({ label, now, before }: { label: string; now: number | null; before: number | null }) {
  const note = now === null ? "這段期間沒有資料" : before === null ? "上一期沒有資料" : change(now, before);
  return <Tile label={label} value={now === null ? "—" : formatCount(now)} note={note} />;
}
