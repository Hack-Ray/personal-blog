"use client";

import { useEffect, useRef, useState } from "react";
import { readTheme, setTheme, THEME_LABEL, THEMES, type Theme } from "../theme.ts";
import { Icon, type IconName } from "./site-icon.tsx";

const ICON: Record<Theme, IconName> = { system: "system", light: "sun", dark: "moon" };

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
        <Icon name={ICON[theme]} />
      </button>
      {open && (
        <div className="theme-options" role="group" aria-label="色彩模式">
          {THEMES.map((t) => (
            <button key={t} type="button" aria-pressed={t === theme} onClick={() => pick(t)}>
              <Icon name={ICON[t]} />
              {THEME_LABEL[t]}
              {t === theme && <Icon name="check" size={16} className="picked" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
