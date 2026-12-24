import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { api, errorMessage, type AnalyticsReport, type AnalyticsSourceName, type Infrastructure, type SearchItem, type SourceStatus } from "../api.ts";
import {
  RANGES,
  type Range,
  daysBetween,
  formatBytes,
  formatCompact,
  formatCount,
  formatDay,
  formatPercent,
  formatPosition,
  linePath,
  nearestIndex,
  niceTicks,
  pagePath,
  seriesFor,
  shouldAutoSync,
} from "./analytics.ts";
import { useRetryAfterSignIn } from "../retry.ts";

const time = new Intl.DateTimeFormat("zh-TW", { dateStyle: "short", timeStyle: "short" });

const SOURCES: Record<AnalyticsSourceName, { title: string; keys: string[] }> = {
  cloudflare: { title: "Cloudflare 流量", keys: ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ZONE_ID"] },
  search_console: { title: "Google 搜尋", keys: ["GSC_SITE_URL", "GSC_CREDENTIALS_FILE"] },
};

export function AnalyticsPage() {
  const [range, setRange] = useState<Range>(28);
  const [report, setReport] = useState<AnalyticsReport>();
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [syncError, setSyncError] = useState("");
  const [infraError, setInfraError] = useState("");
  const [infra, setInfra] = useState<Infrastructure>();
  const rangeRef = useRef(range);
  const latest = useRef(0);
  const latestInfra = useRef(0);

  const loadInfra = useCallback(async (refresh: boolean) => {
    const request = ++latestInfra.current;
    try {
      const r = await api.infrastructure(rangeRef.current, refresh);
      if (request !== latestInfra.current) return;
      setInfra(r);
      setInfraError("");
    } catch (e) {
      if (request === latestInfra.current) setInfraError(errorMessage(e));
    }
  }, []);

  // Only the newest request is shown, so a slow answer for an earlier range cannot replace it.
  const load = useCallback(async () => {
    const request = ++latest.current;
    setLoading(true);
    try {
      const r = await api.analytics(rangeRef.current);
      if (request !== latest.current) return undefined;
      setReport(r);
      setError("");
      return r;
    } catch (e) {
      if (request === latest.current) setError(errorMessage(e));
      return undefined;
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, []);

  const sync = useCallback(
    async (force: boolean) => {
      setSyncing(true);
      setSyncError("");
      try {
        await api.syncAnalytics(force);
      } catch (e) {
        setSyncError(errorMessage(e));
      }
      await Promise.all([load(), force && loadInfra(true)]);
      setSyncing(false);
    },
    [load, loadInfra],
  );

  // Opening the page refreshes stale data once; switching ranges only reads what is stored.
  useEffect(() => {
    let cancelled = false;
    void loadInfra(false);
    void load().then((r) => {
      if (!cancelled && r && shouldAutoSync(r.sources)) void sync(false);
    });
    return () => void (cancelled = true);
  }, [load, loadInfra, sync]);

  useRetryAfterSignIn(error !== "", load);
  useRetryAfterSignIn(infraError !== "", () => void loadInfra(false));

  const choose = (r: Range) => {
    setRange(r);
    rangeRef.current = r;
    void load();
    void loadInfra(false);
  };

  const status = (name: AnalyticsSourceName) => report?.sources.find((s) => s.source === name);
  const anyConfigured = (report?.sources.some((s) => s.configured) ?? false) || (infra?.configured ?? false);

  return (
    <div className="analytics">
      <div className="toolbar">
        <a href="#/">← 文章列表</a>
        <h1>流量數據</h1>
        <a className="button" href="#/review">
          寫作回顧
        </a>
        {anyConfigured && (
          <button type="button" disabled={syncing} onClick={() => void sync(true)}>
            立即更新
          </button>
        )}
      </div>
      {anyConfigured && (
        <div className="analytics-controls">
          <div role="group" className="tabs" aria-label="期間">
            {RANGES.map((r) => (
              <button key={r} type="button" aria-pressed={range === r} onClick={() => choose(r)}>
                {r} 天
              </button>
            ))}
          </div>
          <span className="hint" role="status">
            {syncing ? "更新中…" : report && `${report.start} – ${report.end}（UTC）`}
          </span>
        </div>
      )}
      {[error, syncError, infraError].map((text, i) => text && <p key={i} className="banner">{text}</p>)}
      {!report && !error && <p>載入中…</p>}
      {report && (
        <div className={loading || syncing ? "analytics-body refreshing" : "analytics-body"}>
          {report.sources.map((s) => s.configured && s.error && <SyncError key={s.source} status={s} />)}
          <TrafficSection report={report} status={status("cloudflare")!} />
          <SearchSection report={report} status={status("search_console")!} />
          {infra?.configured && <InfrastructureSection infra={infra} />}
        </div>
      )}
    </div>
  );
}

export function SyncError({ status }: { status: SourceStatus }) {
  return (
    <p className="banner">
      {SOURCES[status.source].title}更新失敗：{status.error}
      <br />
      <span className="hint">
        {status.synced_at ? `下面是 ${time.format(new Date(status.synced_at))} 更新的資料。` : "還沒有成功更新過。"}
        處理方式見 docs/analytics.md 的「疑難排解」。
      </span>
    </p>
  );
}

function SetupCard({ source }: { source: AnalyticsSourceName }) {
  const { title, keys } = SOURCES[source];
  return (
    <div className="setup-card">
      <p>
        尚未設定。在 <code>backend/.env</code> 設定 {keys.map((k, i) => <span key={k}>{i > 0 && " 與 "}<code>{k}</code></span>)}
        ，重新啟動 CMS 後就會顯示 {title}。
      </p>
      <p className="hint">
        步驟見 repo 的 <code>docs/analytics.md</code>。沒有設定時 CMS 不會連線到{source === "cloudflare" ? " Cloudflare" : " Google"}。
      </p>
    </div>
  );
}

function SectionHeader({ title, status }: { title: string; status: SourceStatus }) {
  return (
    <div className="section-header">
      <h2>{title}</h2>
      {status.configured && status.synced_at && <span className="hint">更新於 {time.format(new Date(status.synced_at))}</span>}
    </div>
  );
}

function TrafficSection({ report, status }: { report: AnalyticsReport; status: SourceStatus }) {
  const title = SOURCES.cloudflare.title;
  if (!status.configured)
    return (
      <section className="analytics-section">
        <SectionHeader title={title} status={status} />
        <SetupCard source="cloudflare" />
      </section>
    );
  const t = report.traffic_totals;
  const days = daysBetween(report.start, report.end);
  return (
    <section className="analytics-section">
      <SectionHeader title={title} status={status} />
      <div className="tiles">
        <Tile label="請求數" value={formatCount(t.requests)} />
        <Tile label="頁面瀏覽" value={formatCount(t.page_views)} />
        <Tile label="不重複訪客" value={formatCount(t.visitors)} />
        <Tile label="流量" value={formatBytes(t.bytes)} />
        <Tile label="快取命中率" value={formatPercent(t.cache_hit_ratio)} />
      </div>
      {report.traffic.length === 0 ? (
        <p className="hint">這段期間還沒有資料。</p>
      ) : (
        <ChartCard title="每日頁面瀏覽與不重複訪客">
          <LineChart
            days={days}
            series={[
              { name: "頁面瀏覽", color: "var(--series-1)", values: seriesFor(days, report.traffic, (d) => d.page_views) },
              { name: "不重複訪客", color: "var(--series-2)", values: seriesFor(days, report.traffic, (d) => d.visitors) },
            ]}
          />
        </ChartCard>
      )}
      <p className="hint note">
        Cloudflare 的「不重複訪客」是每天依 IP 位址計算的近似值，同一人換網路會多算、多人共用 IP 會少算；期間總數是每日數字相加。第一次設定時只回補最近 30 天，更早的資料要從那天起累積。頁面瀏覽也包含部分機器人。
      </p>
      {report.traffic.length > 0 && (
        <DataTable
          summary="每日數字"
          head={["日期", "請求數", "頁面瀏覽", "不重複訪客", "流量"]}
          rows={report.traffic.map((d) => [d.day, formatCount(d.requests), formatCount(d.page_views), formatCount(d.visitors), formatBytes(d.bytes)])}
        />
      )}
    </section>
  );
}

function SearchSection({ report, status }: { report: AnalyticsReport; status: SourceStatus }) {
  const title = SOURCES.search_console.title;
  if (!status.configured)
    return (
      <section className="analytics-section">
        <SectionHeader title={title} status={status} />
        <SetupCard source="search_console" />
      </section>
    );
  const t = report.search_totals;
  const days = daysBetween(report.start, report.end);
  return (
    <section className="analytics-section">
      <SectionHeader title={title} status={status} />
      <div className="tiles">
        <Tile label="點擊" value={formatCount(t.clicks)} />
        <Tile label="曝光" value={formatCount(t.impressions)} />
        <Tile label="點閱率" value={formatPercent(t.ctr)} />
        <Tile label="平均排名" value={formatPosition(t.position)} />
      </div>
      {report.search.length === 0 ? (
        <p className="hint">這段期間還沒有資料。</p>
      ) : (
        <div className="chart-pair">
          <ChartCard title="每日點擊">
            <LineChart days={days} series={[{ name: "點擊", color: "var(--series-1)", values: seriesFor(days, report.search, (d) => d.clicks) }]} />
          </ChartCard>
          <ChartCard title="每日曝光">
            <LineChart days={days} series={[{ name: "曝光", color: "var(--series-2)", values: seriesFor(days, report.search, (d) => d.impressions) }]} />
          </ChartCard>
        </div>
      )}
      <p className="hint note">Google 的資料約晚 2–3 天才出現，所以最近幾天是空的；日期以美國太平洋時間計算。平均排名以曝光數加權。</p>
      <div className="top-lists">
        <TopTable title="熱門搜尋字詞" keyLabel="字詞" items={report.top_queries} render={(k) => k} />
        <TopTable
          title="熱門頁面"
          keyLabel="頁面"
          items={report.top_pages}
          render={pageLink}
        />
      </div>
      {report.search.length > 0 && (
        <DataTable
          summary="每日數字"
          head={["日期", "點擊", "曝光", "點閱率", "平均排名"]}
          rows={report.search.map((d) => [d.day, formatCount(d.clicks), formatCount(d.impressions), formatPercent(d.ctr), formatPosition(d.position)])}
        />
      )}
    </section>
  );
}

export const pageLink = (key: string) =>
  /^https?:\/\//.test(key) ? (
    <a href={key} target="_blank" rel="noreferrer">
      {pagePath(key)}
    </a>
  ) : (
    key
  );

const percent = (n: number | null) => (n === null ? "—" : `${n.toFixed(1)}%`);

function InfrastructureSection({ infra }: { infra: Infrastructure }) {
  const days = daysBetween(infra.start, infra.end);
  const cpu = infra.host.map((d) => d.cpu_average).filter((n): n is number => n !== null);
  const peak = infra.host.map((d) => d.cpu_maximum).filter((n): n is number => n !== null);
  const failures = infra.host.reduce((sum, d) => sum + d.status_check_failures, 0);
  const backup = infra.latest_backup;
  return (
    <section className="analytics-section">
      <div className="section-header">
        <h2>基礎設施</h2>
        {infra.fetched_at && <span className="hint">更新於 {time.format(new Date(infra.fetched_at))}</span>}
      </div>
      {infra.error && <p className="banner">讀取 AWS 失敗：{infra.error}</p>}
      <div className="tiles">
        <Tile label="平均 CPU" value={percent(cpu.length ? cpu.reduce((a, b) => a + b, 0) / cpu.length : null)} />
        <Tile label="最高 CPU" value={percent(peak.length ? Math.max(...peak) : null)} />
        <Tile label="網路流入" value={formatBytes(infra.host.reduce((sum, d) => sum + d.network_in, 0))} />
        <Tile label="網路流出" value={formatBytes(infra.host.reduce((sum, d) => sum + d.network_out, 0))} />
        <Tile label="狀態檢查" value={failures === 0 ? "正常" : `${formatCount(failures)} 次失敗`} />
      </div>
      {infra.host.length === 0 ? (
        <p className="hint">這段期間還沒有主機資料。</p>
      ) : (
        <div className="chart-pair">
          <ChartCard title="每日 CPU（%）">
            <LineChart
              days={days}
              series={[
                { name: "平均", color: "var(--series-1)", values: seriesFor(days, infra.host, (d) => d.cpu_average) },
                { name: "最高", color: "var(--series-2)", values: seriesFor(days, infra.host, (d) => d.cpu_maximum) },
              ]}
            />
          </ChartCard>
          <ChartCard title="每日網路流量（bytes）">
            <LineChart
              days={days}
              series={[
                { name: "流入", color: "var(--series-1)", values: seriesFor(days, infra.host, (d) => d.network_in) },
                { name: "流出", color: "var(--series-2)", values: seriesFor(days, infra.host, (d) => d.network_out) },
              ]}
            />
          </ChartCard>
        </div>
      )}
      {infra.bucket && (
        <div className="tiles">
          <Tile label="最近一次備份" value={backup ? time.format(new Date(backup.modified)) : "沒有備份"} />
          <Tile label="最近備份大小" value={backup ? formatBytes(backup.size) : "—"} />
          <Tile label="備份 bucket 大小" value={infra.bucket_bytes === null ? "—" : formatBytes(infra.bucket_bytes)} />
          <Tile label="備份 bucket 檔案數" value={infra.bucket_objects === null ? "—" : formatCount(infra.bucket_objects)} />
        </div>
      )}
      <p className="hint note">
        資料來自 CloudWatch 與 S3，每 5 分鐘最多讀取一次，「立即更新」會重新讀取。主機沒有安裝 CloudWatch agent，所以沒有記憶體與磁碟用量。S3 的 bucket 大小與檔案數一天更新一次，約晚一天；檔案數包含 checksum 檔與保留中的舊版本。
      </p>
      {infra.host.length > 0 && (
        <DataTable
          summary="每日數字"
          head={["日期", "平均 CPU", "最高 CPU", "流入", "流出", "狀態檢查失敗"]}
          rows={infra.host.map((d) => [d.day, percent(d.cpu_average), percent(d.cpu_maximum), formatBytes(d.network_in), formatBytes(d.network_out), formatCount(d.status_check_failures)])}
        />
      )}
    </section>
  );
}

export function Tile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="tile">
      <div className="tile-label">{label}</div>
      <div className="tile-value">{value}</div>
      {note && <div className="tile-label">{note}</div>}
    </div>
  );
}

function ChartCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <figure className="chart-card">
      <figcaption>{title}</figcaption>
      {children}
    </figure>
  );
}

export function TopTable({ title, keyLabel, items, render }: { title: string; keyLabel: string; items: SearchItem[]; render: (key: string) => React.ReactNode }) {
  return (
    <div className="top-table">
      <h3>{title}</h3>
      {items.length === 0 ? (
        <p className="hint">這段期間沒有資料。</p>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>{keyLabel}</th>
                <th className="num">點擊</th>
                <th className="num">曝光</th>
                <th className="num">點閱率</th>
                <th className="num">排名</th>
              </tr>
            </thead>
            <tbody>
              {items.map((q) => (
                <tr key={q.key}>
                  <td className="key">{render(q.key)}</td>
                  <td className="num">{formatCount(q.clicks)}</td>
                  <td className="num">{formatCount(q.impressions)}</td>
                  <td className="num">{formatPercent(q.ctr)}</td>
                  <td className="num">{formatPosition(q.position)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function DataTable({ summary, head, rows }: { summary: string; head: string[]; rows: string[][] }) {
  return (
    <details className="data-table">
      <summary>{summary}</summary>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {head.map((h, i) => (
                <th key={h} className={i > 0 ? "num" : undefined}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r[0]}>
                {r.map((cell, i) => (
                  <td key={i} className={i > 0 ? "num" : undefined}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

interface Series {
  name: string;
  color: string;
  values: (number | null)[];
}

const PLOT_HEIGHT = 160;
const MARGIN = { top: 8, right: 8, bottom: 24, left: 44 };

function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry!.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

function LineChart({ days, series }: { days: string[]; series: Series[] }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [picked, setActive] = useState<number | null>(null);
  const active = picked !== null && picked < days.length ? picked : null; // a shorter range may have loaded since
  const plotWidth = Math.max(0, width - MARGIN.left - MARGIN.right);
  const max = Math.max(0, ...series.flatMap((s) => s.values.map((v) => v ?? 0)));
  const ticks = niceTicks(max);
  const top = ticks[ticks.length - 1]!;
  const x = (i: number) => MARGIN.left + (days.length <= 1 ? plotWidth / 2 : (i / (days.length - 1)) * plotWidth);
  const y = (v: number) => MARGIN.top + PLOT_HEIGHT - (v / top) * PLOT_HEIGHT;
  const labelDays = [0, Math.floor((days.length - 1) / 2), days.length - 1].filter((v, i, a) => a.indexOf(v) === i);

  const pick = (clientX: number, target: Element) => {
    const box = target.getBoundingClientRect();
    setActive(nearestIndex(clientX - box.left - MARGIN.left, plotWidth, days.length));
  };
  const onKey = (e: React.KeyboardEvent) => {
    const step = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    setActive((a) => Math.min(days.length - 1, Math.max(0, (a ?? days.length - 1) + step)));
  };

  return (
    <div className="line-chart" ref={ref}>
      {series.length > 1 && (
        <ul className="legend">
          {series.map((s) => (
            <li key={s.name}>
              <span className="line-key" style={{ background: s.color }} />
              {s.name}
            </li>
          ))}
        </ul>
      )}
      {width > 0 && (
        <div className="plot">
          <svg
            width={width}
            height={MARGIN.top + PLOT_HEIGHT + MARGIN.bottom}
            role="img"
            aria-label={`${series.map((s) => s.name).join("與")}，${days[0]} 到 ${days[days.length - 1]}；用左右鍵逐日查看`}
            tabIndex={0}
            onPointerMove={(e) => pick(e.clientX, e.currentTarget)}
            onPointerLeave={() => setActive(null)}
            onFocus={() => setActive((a) => a ?? days.length - 1)}
            onBlur={() => setActive(null)}
            onKeyDown={onKey}
          >
            {ticks.map((t) => (
              <g key={t}>
                <line className={t === 0 ? "axis" : "grid"} x1={MARGIN.left} x2={MARGIN.left + plotWidth} y1={y(t)} y2={y(t)} />
                <text className="tick" x={MARGIN.left - 6} y={y(t)} dy="0.32em" textAnchor="end">
                  {formatCompact(t)}
                </text>
              </g>
            ))}
            {labelDays.map((i, n) => (
              <text
                key={i}
                className="tick"
                x={x(i)}
                y={MARGIN.top + PLOT_HEIGHT + 16}
                textAnchor={labelDays.length > 1 && n === 0 ? "start" : n === labelDays.length - 1 && labelDays.length > 1 ? "end" : "middle"}
              >
                {formatDay(days[i]!)}
              </text>
            ))}
            {active !== null && <line className="crosshair" x1={x(active)} x2={x(active)} y1={MARGIN.top} y2={MARGIN.top + PLOT_HEIGHT} />}
            {series.map((s) => (
              <path key={s.name} d={linePath(s.values, x, y)} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            ))}
            {active !== null &&
              series.map((s) => {
                const v = s.values[active];
                return v === null || v === undefined ? null : <circle key={s.name} className="marker" cx={x(active)} cy={y(v)} r={4} fill={s.color} />;
              })}
          </svg>
          {active !== null && (
            <div
              className="chart-tooltip"
              style={x(active) > width / 2 ? { right: width - x(active) + 12 } : { left: x(active) + 12 }}
              aria-hidden="true"
            >
              <div className="tooltip-day">{days[active]}</div>
              {series.map((s) => (
                <div key={s.name} className="tooltip-row">
                  <span className="line-key" style={{ background: s.color }} />
                  <strong>{s.values[active] === null ? "無資料" : formatCount(s.values[active]!)}</strong>
                  <span>{s.name}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
