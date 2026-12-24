"use client";

import Link from "next/link";
import { type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { highlight, search, snippet, terms } from "../../content/search.ts";
import { subscribeSearch, getSearchSnapshot, getServerSearchSnapshot, startSearch } from "./load-index.ts";
import { Highlight } from "./highlight.tsx";
import { SearchStatus } from "./search-status.tsx";
import { rememberSearch } from "./recent.ts";
import { onQueryChange, readQuery } from "./query.ts";
import { TIME_ZONE } from "../../site.ts";

const dateFormat = new Intl.DateTimeFormat("zh-TW", { dateStyle: "medium", timeZone: TIME_ZONE });

/** Rows shown at first and added by each press of the button: drawing a thousand takes a phone about a second per keystroke. */
const ROWS = 50;

/** The list the reader made longer last. Kept outside the component, so Back from an article finds the page as long as it was. */
let expanded = { list: "", rows: ROWS };

/** The children show once a finished search has found nothing. */
export function SearchResults({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(subscribeSearch, getSearchSnapshot, getServerSearchSnapshot);
  const [loadedQuery, setLoadedQuery] = useState<string>();
  const [picked, setPicked] = useState<string>();
  const [more, setMore] = useState(expanded);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const sync = () => setLoadedQuery(readQuery());
    sync();
    const unsubscribe = onQueryChange(sync);
    void startSearch();
    return unsubscribe;
  }, []);

  const hits = useMemo(() => search(snapshot.docs, loadedQuery ?? ""), [snapshot.docs, loadedQuery]);
  const topics = useMemo(() => topicCounts(hits.map(({ doc }) => doc.topic)), [hits]);
  const topic = topics.some(([name]) => name === picked) ? picked : undefined;
  // A new query may have no results in the picked topic; it then goes back to showing them all.
  if (picked !== topic && snapshot.phase === "complete") setPicked(undefined);
  const shown = topic === undefined ? hits : hits.filter(({ doc }) => doc.topic === topic);
  // Another query or topic is another list, which starts short.
  const listKey = `${topic ?? ""}\n${loadedQuery}`;
  const rows = more.list === listKey ? more.rows : ROWS;
  const wanted = terms(loadedQuery ?? "");
  const nothingFound = !!loadedQuery?.trim() && snapshot.phase === "complete" && hits.length === 0;

  return (
    <>
      {loadedQuery?.trim() === "" && <p className="meta">在上方搜尋列輸入關鍵字。</p>}
      <SearchStatus snapshot={snapshot} count={loadedQuery?.trim() ? shown.length : undefined} />
      {/* Also for one topic: older years may add another, and a filter that came later would push the results down. */}
      {topics.length > 0 && (
        <div role="group" aria-label="依主題篩選結果">
          <ul
            className="taxon-index topic-filter"
            // Not for a press: the chip would move from under the pointer before the click.
            onFocus={(e) => e.target.matches(":focus-visible") && reveal(e.target)}
            onClick={(e) => {
              const chip = (e.target as Element).closest("button");
              if (chip) reveal(chip);
            }}
          >
            <li>
              <button type="button" aria-pressed={topic === undefined} onClick={() => setPicked(undefined)}>
                全部<span className="meta">{hits.length}</span>
              </button>
            </li>
            {topics.map(([name, count]) => (
              <li key={name}>
                <button type="button" aria-pressed={name === topic} onClick={() => setPicked(name)}>
                  {name}
                  <span className="meta">{count}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <ul ref={list} className="article-list" onClick={(e) => (e.target as Element).closest("a") && rememberSearch(loadedQuery ?? "")}>
        {shown.slice(0, rows).map(({ doc, prepared }) => (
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
      {shown.length > rows && (
        <button
          type="button"
          className="button"
          onClick={() => {
            expanded = { list: listKey, rows: rows + ROWS };
            flushSync(() => setMore(expanded));
            // The last press removes the button, and the focus with it.
            list.current!.children[rows].querySelector("a")!.focus();
          }}
        >
          顯示更多（還有 {shown.length - rows} 篇）
        </button>
      )}
      {nothingFound && (
        <>
          <p>換個關鍵字，或減少字詞再試一次。</p>
          {children}
        </>
      )}
    </>
  );
}

/** Scrolls the filter row, and never the page, until the chip and its focus ring are in view; browsers leave a partly visible one. */
function reveal(chip: Element) {
  const row = chip.closest("ul")!;
  const RING = 6;
  const { left, right } = row.getBoundingClientRect();
  const box = chip.getBoundingClientRect();
  if (box.left - RING < left) row.scrollLeft += box.left - RING - left;
  else if (box.right + RING > right) row.scrollLeft += box.right + RING - right;
}

/** Each topic with its number of results, most first. */
function topicCounts(names: string[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}
