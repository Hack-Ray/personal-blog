"use client";

import { useEffect } from "react";

const GAP = 16;

/**
 * Puts the footnotes in the margin beside their references where the window has room (the same width as in globals.css).
 * They stay one list at the end of the article for screen readers, narrow windows, paper and readers without scripts.
 */
export function Sidenotes({ html }: { html: string }) {
  useEffect(() => {
    const body = document.querySelector<HTMLElement>(".article-body");
    const notes = body?.querySelector<HTMLElement>(".footnotes");
    if (!body || !notes) return;
    const items = [...notes.querySelectorAll<HTMLElement>(":scope > ol > li")];
    const room = matchMedia("screen and (min-width: 1240px)");

    const place = () => {
      notes.classList.toggle("in-margin", room.matches);
      if (!room.matches) return;
      const origin = body.getBoundingClientRect().top;
      const span = (el: Element) => {
        const { top, bottom } = el.getBoundingClientRect();
        return { top: top - origin, bottom: bottom - origin };
      };
      const figures = [...body.querySelectorAll(":scope > .wide")].map(span);
      let free = 0;
      items.forEach((note, i) => {
        const line = span(body.querySelector(`#fnref_${i + 1}`)!.parentElement!);
        const height = note.offsetHeight;
        let top = Math.max(line.top, free);
        for (const f of figures) if (top < f.bottom + GAP && top + height > f.top - GAP) top = f.bottom + GAP;
        note.style.setProperty("--note-top", `${top}px`);
        free = top + height + GAP;
      });
    };

    // Images that load, code that unfolds and a new window size all move the references.
    const observer = new ResizeObserver(place);
    observer.observe(body);
    room.addEventListener("change", place);
    return () => {
      observer.disconnect();
      room.removeEventListener("change", place);
    };
  }, [html]);

  return null;
}
