"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type KeyboardEvent, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { highlight, search, terms } from "../content/search.ts";
import { BASE_PATH } from "../site.ts";
import { Icon } from "./site-icon.tsx";
import { subscribeSearch, getSearchSnapshot, getServerSearchSnapshot, prefetchSearch, startSearch } from "../app/search/load-index.ts";
import { Highlight } from "../app/search/highlight.tsx";
import { forgetSearches, readRecent, rememberSearch } from "../app/search/recent.ts";
import { SearchStatus } from "../app/search/search-status.tsx";
import { onQueryChange, readQuery, writeQuery } from "../app/search/query.ts";

const PREVIEW_LIMIT = 5;

export function HeaderSearch() {
  const pathname = usePathname();
  const onSearchPage = pathname === "/search/";
  const [query, setQuery] = useState("");
  const snapshot = useSyncExternalStore(subscribeSearch, getSearchSnapshot, getServerSearchSnapshot);
  const [open, setOpen] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const form = useRef<HTMLFormElement>(null);
  const box = useRef<HTMLInputElement>(null);
  const [shortcut, setShortcut] = useState<"⌘K" | "Ctrl K">();

  useEffect(() => {
    if (!onSearchPage) return setQuery("");
    const sync = () => setQuery(readQuery());
    sync();
    return onQueryChange(sync);
  }, [onSearchPage, pathname]);

  useEffect(() => setOpen(false), [pathname]);

  // Safari doesn't focus a tapped link, so a blur can't tell a tap on a result from a tap
  // outside; close on presses outside the form instead.
  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!form.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  useEffect(() => {
    // On Apple devices Ctrl+K deletes to the end of the line in a text field, so only ⌘+K is taken.
    const apple = /Mac|iPhone|iPad/.test(navigator.platform);
    setShortcut(apple ? "⌘K" : "Ctrl K");
    const onShortcut = (e: globalThis.KeyboardEvent) => {
      // Autofill can send a keydown without a key.
      if (e.key?.toLowerCase() !== "k" || e.shiftKey || e.altKey) return;
      if (apple ? !e.metaKey || e.ctrlKey : !e.ctrlKey || e.metaKey) return;
      if (document.querySelector("dialog[open]")) return; // a zoomed image covers the page
      e.preventDefault(); // the browser's own shortcut
      box.current?.focus();
      box.current?.select();
    };
    document.addEventListener("keydown", onShortcut);
    return () => document.removeEventListener("keydown", onShortcut);
  }, []);

  const hits = useMemo(() => search(snapshot.docs, query), [snapshot.docs, query]);
  const wanted = terms(query);
  const showPreview = open && !onSearchPage && query.trim() !== "";
  const showRecent = open && query.trim() === "" && recent.length > 0;

  const change = (q: string) => {
    setQuery(q);
    // A search made since the box got the focus is one of them.
    if (q.trim() === "") setRecent(readRecent());
    setOpen(true);
    if (onSearchPage) writeQuery(q);
  };

  // The arrow keys move the focus through the box and the results or recent searches, so Enter picks the focused one.
  const onKeyDown = (e: KeyboardEvent<HTMLFormElement>) => {
    // An input method uses the arrows to pick characters, and Escape to give them up.
    if (e.nativeEvent.isComposing) return;
    const box = e.currentTarget.querySelector("input")!;
    if (e.key === "Escape") {
      if (e.target !== box) box.focus();
      setOpen(false);
      return;
    }
    // With a modifier the arrows move or select text.
    if (e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((onSearchPage && !showRecent) || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    if (!open) return setOpen(true);
    const stops: HTMLElement[] = [box, ...e.currentTarget.querySelectorAll<HTMLElement>(".search-preview a, .search-preview li button")];
    const at = stops.indexOf(e.target as HTMLElement);
    if (at === -1) return;
    e.preventDefault();
    stops[at + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
  };

  return (
    <form
      ref={form}
      role="search"
      method="get"
      action={`${BASE_PATH}/search/`}
      data-open={open || undefined}
      data-own-row={onSearchPage || undefined}
      onSubmit={(e) => {
        rememberSearch(query);
        if (onSearchPage) e.preventDefault();
      }}
      onPointerEnter={prefetchSearch}
      onFocus={() => setOpen(true)}
      onBlur={(e) => {
        // relatedTarget is null on a tap; only a Tab out of the form closes here.
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={onKeyDown}
    >
      <input
        ref={box}
        type="search"
        aria-keyshortcuts={shortcut && (shortcut === "⌘K" ? "Meta+K" : "Control+K")}
        name="q"
        aria-label="搜尋文章"
        placeholder="搜尋文章"
        autoComplete="off"
        onFocus={() => {
          setRecent(readRecent());
          void startSearch();
        }}
        value={query}
        onChange={(e) => change(e.target.value)}
      />
      <Icon name="search" className="search-icon" />
      {shortcut && !query && (
        <kbd className="search-shortcut" aria-hidden="true">
          {shortcut}
        </kbd>
      )}
      {showRecent && (
        <div className="search-preview recent-searches">
          <p className="meta">
            最近搜尋
            <button
              type="button"
              onClick={() => {
                forgetSearches();
                setRecent([]);
                box.current?.focus();
              }}
            >
              清除
            </button>
          </p>
          <ul>
            {recent.map((q) => (
              <li key={q}>
                <button
                  type="button"
                  onClick={() => {
                    change(q);
                    box.current?.focus();
                  }}
                >
                  {q}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {showPreview && (
        <div className="search-preview" onClick={(e) => (e.target as Element).closest("a") && rememberSearch(query)}>
          <SearchStatus snapshot={snapshot} count={hits.length} />
          {hits.length > 0 && (
            <ul>
              {hits.slice(0, PREVIEW_LIMIT).map(({ doc }) => (
                <li key={doc.docId}>
                  <Link href={doc.path}><Highlight segments={highlight(doc.title, wanted)} /></Link>
                  <span className="meta">
                    {doc.topic}
                    {doc.tags.map((t) => ` · #${t}`).join("")}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {hits.length > PREVIEW_LIMIT && (
            <Link href={`/search/?q=${encodeURIComponent(query)}`} className="meta">
              查看全部 {hits.length} 篇
            </Link>
          )}
        </div>
      )}
    </form>
  );
}
