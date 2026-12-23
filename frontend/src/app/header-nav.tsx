"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

// Less movement than this is a finger trembling, not a change of direction.
const MIN_MOVE = 8;

/** The sticky nav. While the page moves down it is marked for styles/layout.css to slide it away on small screens; moving up brings it back. */
export function HeaderNav({ children }: { children: ReactNode }) {
  const nav = useRef<HTMLElement>(null);
  const [away, setAway] = useState(false);

  useEffect(() => {
    // iOS scrolls past both ends and springs back, which is not the reader changing direction.
    const position = () => Math.min(Math.max(scrollY, 0), document.documentElement.scrollHeight - innerHeight);
    let from = position();
    const onScroll = () => {
      const y = position();
      if (Math.abs(y - from) < MIN_MOVE) return;
      // Until the nav sticks to the top, it scrolls away with the page by itself.
      setAway(y > from && nav.current!.getBoundingClientRect().top <= 0);
      from = y;
    };
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);

  return (
    <nav ref={nav} data-away={away || undefined}>
      {children}
    </nav>
  );
}
