"use client";

import { startSearch, type SearchSnapshot } from "./load-index.ts";

export function SearchStatus({ snapshot, count }: { snapshot: SearchSnapshot; count?: number }) {
  const failed = snapshot.phase === "metadata-error" || snapshot.phase === "body-error";
  const loading = snapshot.phase === "idle" || snapshot.phase === "metadata-loading";
  // Without a query there is nothing for the bars to stand for, so the text shows instead.
  const bars = loading && count !== undefined;
  let message: string;
  if (loading) {
    message = "正在載入搜尋資料…";
  } else if (snapshot.phase === "metadata-error") {
    message = "無法載入搜尋資料。請重試；若持續失敗，請重新載入頁面。";
  } else if (snapshot.phase === "complete") {
    message = count === undefined ? "" : `${count} 篇符合`;
  } else {
    const progress = `已搜尋 ${snapshot.loadedYears}/${snapshot.totalYears} 年全文`;
    const matches = count === undefined ? "" : `目前 ${count} 篇符合 · `;
    message = snapshot.phase === "body-error"
      ? `${matches}${progress}。${snapshot.failedYear} 年資料載入失敗，結果尚未完整。請重試；若持續失敗，請重新載入頁面。`
      : `${matches}${progress}，正在搜尋較舊文章…`;
  }
  return (
    <div className="search-status">
      <p className={bars ? "visually-hidden" : "meta"} role="status" data-search-phase={snapshot.phase}>{message}</p>
      {bars && <Skeleton />}
      {failed && (
        <div className="search-retry">
          <button type="button" className="button" onClick={() => { void startSearch(); }}>重試搜尋</button>
          <button type="button" className="button" onClick={() => window.location.reload()}>重新載入頁面</button>
        </div>
      )}
    </div>
  );
}

/** Grey bars where the first results will be; the status above says the same to a screen reader. */
function Skeleton() {
  return (
    <div className="skeleton" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div key={i}>
          <span />
          <span />
        </div>
      ))}
    </div>
  );
}
