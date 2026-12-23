"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { type KeyboardEvent, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { highlight, search, terms } from "../content/search.ts";
import { BASE_PATH } from "../site.ts";
import { subscribeSearch, getSearchSnapshot, getServerSearchSnapshot, prefetchSearch, startSearch } from "./search/load-index.ts";
import { Highlight } from "./search/highlight.tsx";
import { SearchStatus } from "./search/search-status.tsx";
import { onQueryChange, readQuery, writeQuery } from "./search/query.ts";

const PREVIEW_LIMIT = 5;

export function HeaderSearch() {
  const pathname = usePathname();
  const onSearchPage = pathname === "/search/";
  const [query, setQuery] = useState("");
  const snapshot = useSyncExternalStore(subscribeSearch, getSearchSnapshot, getServerSearchSnapshot);
  const [open, setOpen] = useState(false);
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

  // The arrow keys move the focus through the box and the result links, so Enter opens the focused result.
  const onKeyDown = (e: KeyboardEvent<HTMLFormElement>) => {
    const box = e.currentTarget.querySelector("input")!;
    if (e.key === "Escape") {
      if (e.target !== box) box.focus();
      setOpen(false);
      return;
    }
    // An input method uses the arrows to pick characters; with a modifier they move or select text.
    if (e.nativeEvent.isComposing || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    if (onSearchPage || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    if (!open) return setOpen(true);
    const stops: HTMLElement[] = [box, ...e.currentTarget.querySelectorAll<HTMLElement>(".search-preview a")];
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
      onSubmit={(e) => onSearchPage && e.preventDefault()}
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
        onFocus={() => { void startSearch(); }}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
          if (onSearchPage) writeQuery(e.target.value);
        }}
      />
      <svg className="search-icon" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="M16 16l5 5" />
      </svg>
      {shortcut && !query && (
        <kbd className="search-shortcut" aria-hidden="true">
          {shortcut}
        </kbd>
      )}
      {showPreview && (
        <div className="search-preview">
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
