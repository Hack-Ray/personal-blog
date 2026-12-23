"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { readTheme, setTheme, THEME_LABEL, THEMES, type Theme } from "../theme.ts";

// Inline SVG: the ◐ ☀ ☾ glyphs are missing or tiny in common system fonts.
const ICON: Record<Theme, ReactNode> = {
  system: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor" />
    </>
  ),
  light: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </>
  ),
  dark: <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />,
};

function Icon({ theme }: { theme: Theme }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      {ICON[theme]}
    </svg>
  );
}

/** A button that opens the three colour modes to pick from. */
export function ThemeToggle() {
  const [theme, setCurrent] = useState<Theme>("system");
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  useEffect(() => setCurrent(readTheme()), []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    addEventListener("pointerdown", onPointer);
    addEventListener("keydown", onKey);
    return () => {
      removeEventListener("pointerdown", onPointer);
      removeEventListener("keydown", onKey);
    };
  }, [open]);

  const pick = (next: Theme) => {
    setCurrent(next);
    setOpen(false);
    toggle.current?.focus();
    const fades = "startViewTransition" in document && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    // A second pick skips the first one's fade, which rejects "ready"; the theme is set either way.
    if (fades) document.startViewTransition(() => setTheme(next)).ready.catch(() => {});
    else setTheme(next);
  };

  return (
    <div
      className="theme-menu"
      ref={menu}
      onBlur={(e) => {
        // Tabbing on closes it. A tap on Safari's buttons blurs without a new target, and must not.
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        className="icon-button theme-toggle"
        ref={toggle}
        aria-label={`色彩模式：${THEME_LABEL[theme]}`}
        aria-expanded={open}
        title={`色彩模式：${THEME_LABEL[theme]}`}
        onClick={() => setOpen(!open)}
      >
        <Icon theme={theme} />
      </button>
      {open && (
        <div className="theme-options" role="group" aria-label="色彩模式">
          {THEMES.map((t) => (
            <button key={t} type="button" aria-pressed={t === theme} onClick={() => pick(t)}>
              <Icon theme={t} />
              {THEME_LABEL[t]}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
