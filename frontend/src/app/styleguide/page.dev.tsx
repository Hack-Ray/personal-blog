"use client";

import { type SyntheticEvent, useEffect, useState } from "react";
import { BASE_PATH } from "../../site.ts";

const WIDTHS = { 手機: 390, 桌面: 1280 };

/** The main components in both themes, for looking at a style change. Only `next dev` serves it (next.config.ts). */
export default function Styleguide() {
  const [width, setWidth] = useState<number>();
  // Frames in the server's HTML could finish loading before onLoad is attached.
  useEffect(() => setWidth(WIDTHS.手機), []);
  const show = (theme: string) => (e: SyntheticEvent<HTMLIFrameElement>) => {
    const frame = e.currentTarget;
    const { documentElement: root, body } = frame.contentDocument!;
    root.dataset.theme = theme;
    // The content may still be streaming in.
    new ResizeObserver(() => (frame.style.height = `${body.scrollHeight}px`)).observe(body);
  };
  return (
    <>
      <h1>樣式展示</h1>
      <p className="search-retry">
        {Object.entries(WIDTHS).map(([label, px]) => (
          <button key={label} type="button" className={px === width ? "button button-primary" : "button"} aria-pressed={px === width} onClick={() => setWidth(px)}>
            {label} {px}px
          </button>
        ))}
      </p>
      {/* Frames, so that each has its own theme and its own width for media queries. */}
      <div style={{ display: "flex", gap: 16, width: "calc(100vw - 48px)", marginLeft: "calc(50% - 50vw + 24px)", overflowX: "auto" }}>
        {width && ["light", "dark"].map((theme) => (
          <iframe key={`${theme}-${width}`} title={theme} src={`${BASE_PATH}/styleguide/parts/`} width={width} style={{ flex: "none", border: "1px solid var(--border)" }} onLoad={show(theme)} />
        ))}
      </div>
    </>
  );
}
