"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { highlight, search, snippet, terms } from "../../content/search.ts";
import { subscribeSearch, getSearchSnapshot, getServerSearchSnapshot, startSearch } from "./load-index.ts";
import { Highlight } from "./highlight.tsx";
import { SearchStatus } from "./search-status.tsx";
import { onQueryChange, readQuery } from "./query.ts";

const dateFormat = new Intl.DateTimeFormat("zh-TW", { dateStyle: "medium", timeZone: "Asia/Taipei" });

/** The children show once a finished search has found nothing. */
export function SearchResults({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(subscribeSearch, getSearchSnapshot, getServerSearchSnapshot);
  const [loadedQuery, setLoadedQuery] = useState<string>();

  useEffect(() => {
    const sync = () => setLoadedQuery(readQuery());
    sync();
    const unsubscribe = onQueryChange(sync);
    void startSearch();
    return unsubscribe;
  }, []);

  const hits = useMemo(() => search(snapshot.docs, loadedQuery ?? ""), [snapshot.docs, loadedQuery]);
  const wanted = terms(loadedQuery ?? "");
  const nothingFound = !!loadedQuery?.trim() && snapshot.phase === "complete" && hits.length === 0;

  return (
    <>
      {loadedQuery?.trim() === "" && <p className="meta">在上方搜尋列輸入關鍵字。</p>}
      <SearchStatus snapshot={snapshot} count={loadedQuery?.trim() ? hits.length : undefined} />
      <ul className="article-list">
        {hits.map(({ doc, prepared }) => (
          <li key={doc.docId}>
            <div>
              <Link href={doc.path}><Highlight segments={highlight(doc.title, wanted)} /></Link>
              <p className="meta">
                {dateFormat.format(new Date(doc.publishedAt))} · {doc.topic}
                {doc.tags.map((t) => ` · #${t}`).join("")}
              </p>
              {prepared.text && <p className="snippet"><Highlight segments={snippet(prepared, wanted)} /></p>}
            </div>
          </li>
        ))}
      </ul>
      {nothingFound && (
        <>
          <p>換個關鍵字，或減少字詞再試一次。也可以從這裡開始：</p>
          {children}
        </>
      )}
    </>
  );
}
