import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ACCESS_LOGOUT, api, errorMessage, type ArticleState, type ArticleSummary, type SignInMethod, type Taxon } from "../api.ts";
import { copyOf } from "./article-copy.ts";
import { type ArticleFilter, NO_FILTER, distinctTaxa, filterArticles, isFiltering } from "./article-filter.ts";
import { STATE_LABEL } from "../labels.ts";
import { useRetryAfterSignIn } from "../retry.ts";
import { SystemStatusLine } from "../releases/system-status-line.tsx";
import { writingReminder } from "./writing-reminder.ts";

type Tab = "live" | "pending_deletion";

const LIVE_STATES = ["draft", "published", "archived"] as const;

// Outlives the page, so coming back from an article shows the same list. A reload starts over.
let lastFilter = NO_FILTER;

const date = new Intl.DateTimeFormat("zh-TW", { dateStyle: "medium" });

const ACTIONS: Record<ArticleState, { label: string; run: (docId: string) => Promise<unknown>; confirm?: string }[]> = {
  draft: [{ label: "刪除", run: api.remove }],
  published: [
    { label: "封存", run: api.archive },
    { label: "刪除", run: api.remove },
  ],
  archived: [{ label: "刪除", run: api.remove }],
  pending_deletion: [
    { label: "復原", run: api.restore },
    { label: "永久刪除", run: api.purge, confirm: "永久刪除後無法復原，確定嗎？" },
  ],
};

export function ArticleList({ method }: { method: SignInMethod }) {
  const [tab, setTab] = useState<Tab>("live");
  const [filter, setFilter] = useState(lastFilter);
  const [articles, setArticles] = useState<ArticleSummary[]>();
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState("");
  const [copying, setCopying] = useState(false);
  const acting = useRef(new Set<string>());
  const latest = useRef(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const toolbar = useRef<HTMLDivElement>(null);
  const titleBox = useRef<HTMLInputElement>(null);

  // On a phone the page links collapse into a menu; a click outside or Escape closes it.
  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (!toolbar.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  const load = useCallback(async () => {
    const request = ++latest.current;
    const all = await api.list();
    if (request !== latest.current) return; // an answer from before a later change
    setArticles(all);
    setLoadError("");
  }, []);

  // Both tabs come from one list, so changing tabs shows the right rows at once and only refreshes them.
  const refresh = useCallback(() => void load().catch((e) => setLoadError(String(e))), [load]);
  useEffect(refresh, [refresh, tab]);
  useRetryAfterSignIn(loadError !== "", refresh);

  const narrow = (next: ArticleFilter) => {
    lastFilter = next;
    setFilter(next);
  };
  const items = useMemo(() => (articles ?? []).filter((a) => (a.state === "pending_deletion") === (tab === "pending_deletion")), [articles, tab]);
  const topics = useMemo(() => distinctTaxa(items.map((a) => a.topic)), [items]);
  const series = useMemo(() => distinctTaxa(items.map((a) => a.series)), [items]);
  // The deleted list has no filters of its own.
  const shown = tab === "live" ? filterArticles(items, filter) : items;

  const reminder = tab === "live" ? writingReminder(items, Date.now()) : "";

  const act = async (run: (docId: string) => Promise<unknown>, docId: string, confirmText?: string) => {
    if (acting.current.has(docId)) return; // the second click of a double click
    if (confirmText && !window.confirm(confirmText)) return;
    acting.current.add(docId);
    setError("");
    try {
      await run(docId);
      await load();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      acting.current.delete(docId);
    }
  };

  const duplicate = async (docId: string) => {
    setCopying(true); // disables the buttons, so a second click cannot make a second copy
    setError("");
    try {
      const created = await api.create(copyOf(await api.draft(docId)));
      location.hash = `#/edit/${created.doc_id}`;
    } catch (e) {
      setError(errorMessage(e));
      setCopying(false);
    }
  };

  return (
    <>
      <div className="toolbar" ref={toolbar}>
        <h1>文章</h1>
        <button type="button" className="menu-toggle" aria-expanded={menuOpen} aria-controls="page-links" onClick={() => setMenuOpen((v) => !v)}>
          選單
        </button>
        <nav id="page-links" className={menuOpen ? "page-links open" : "page-links"} aria-label="頁面">
          <a className="button button-primary" href="#/new">
            新增文章
          </a>
          <a className="button" href="#/taxa">
            分類管理
          </a>
          <a className="button" href="#/images">
            圖片管理
          </a>
          <a className="button" href="#/profile">
            網站與關於
          </a>
          <a className="button" href="#/releases">
            網站發布
          </a>
          <a className="button" href="#/analytics">
            流量數據
          </a>
          {method === "cloudflare" ? (
            <a className="button" href={ACCESS_LOGOUT}>
              登出
            </a>
          ) : (
            <>
              <button
                type="button"
                onClick={() => api.signOut().then(() => location.reload(), (e) => setError(`登出失敗：${errorMessage(e)}`))}
              >
                登出
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!window.confirm("登出所有裝置與瀏覽器（包括這一個）？")) return;
                  api.signOutEverywhere().then(() => location.reload(), (e) => setError(`登出失敗：${errorMessage(e)}`));
                }}
              >
                登出所有裝置
              </button>
            </>
          )}
        </nav>
      </div>
      <SystemStatusLine />
      <div role="tablist" className="tabs">
        <button type="button" role="tab" aria-selected={tab === "live"} onClick={() => setTab("live")}>
          所有文章
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "pending_deletion"}
          onClick={() => setTab("pending_deletion")}
        >
          待刪除區
        </button>
      </div>
      {error && <p className="banner">{error}</p>}
      {loadError && <p className="banner">{loadError}</p>}
      {reminder && <p className="hint">{reminder}</p>}
      {tab === "live" && (
        <div className="article-filter" role="search" aria-label="篩選文章">
          <input
            ref={titleBox}
            type="search"
            aria-label="搜尋標題"
            placeholder="搜尋標題"
            value={filter.title}
            onChange={(e) => narrow({ ...filter, title: e.target.value })}
          />
          <select aria-label="狀態" value={filter.state} onChange={(e) => narrow({ ...filter, state: e.target.value as ArticleFilter["state"] })}>
            <option value="">所有狀態</option>
            {LIVE_STATES.map((s) => (
              <option key={s} value={s}>
                {STATE_LABEL[s]}
              </option>
            ))}
          </select>
          <TaxonSelect label="Topic" all="所有 Topic" options={topics} value={filter.topic} onChange={(topic) => narrow({ ...filter, topic })} />
          <TaxonSelect label="系列" all="所有系列" options={series} value={filter.series} onChange={(s) => narrow({ ...filter, series: s })} />
          {isFiltering(filter) && (
            <>
              <span className="hint" role="status">
                {`${shown.length}／${items.length} 篇`}
              </span>
              <button
                type="button"
                onClick={() => {
                  narrow(NO_FILTER);
                  titleBox.current?.focus(); // this button goes away
                }}
              >
                清除篩選
              </button>
            </>
          )}
        </div>
      )}
      <table className="card-table">
        <thead>
          <tr>
            <th>標題</th>
            <th>狀態</th>
            {tab === "pending_deletion" && <th>永久刪除日</th>}
            <th />
          </tr>
        </thead>
        <tbody>
          {shown.map((a) => (
            <tr key={a.doc_id}>
              <td>
                {a.pinned && a.state !== "pending_deletion" && <span className="pin">置頂</span>}
                {a.state === "pending_deletion" ? a.title || "（無標題）" : <a href={`#/edit/${a.doc_id}`}>{a.title || "（無標題）"}</a>}
              </td>
              <td className="muted-cell">{STATE_LABEL[a.state]}</td>
              {tab === "pending_deletion" && <td data-label="永久刪除日">{a.purge_after && date.format(new Date(a.purge_after))}</td>}
              <td className="actions">
                {a.state === "published" && (
                  <button type="button" onClick={() => act((id) => api.setPinned(id, !a.pinned), a.doc_id)}>
                    {a.pinned ? "取消置頂" : "置頂"}
                  </button>
                )}
                {a.state !== "pending_deletion" && (
                  <button
                    type="button"
                    title="用目前的草稿內容建立一篇新草稿，不含網址 slug、置頂與已發布的版本"
                    disabled={copying}
                    onClick={() => duplicate(a.doc_id)}
                  >
                    複製
                  </button>
                )}
                {ACTIONS[a.state].map(({ label, run, confirm }) => (
                  <button key={label} type="button" onClick={() => act(run, a.doc_id, confirm)}>
                    {label}
                  </button>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {articles && shown.length === 0 && <p className="hint">{items.length === 0 ? "沒有文章。" : "沒有符合篩選的文章。"}</p>}
    </>
  );
}

function TaxonSelect(props: { label: string; all: string; options: Taxon[]; value: string; onChange: (slug: string) => void }) {
  const { label, all, options, value, onChange } = props;
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{all}</option>
      {options.map((t) => (
        <option key={t.slug} value={t.slug}>
          {t.name}
        </option>
      ))}
      {/* A filter kept from before its last article changed or went away. */}
      {value && !options.some((t) => t.slug === value) && <option value={value}>{value}</option>}
    </select>
  );
}
