"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";

const DURATION_MS = 200;

/**
 * Fades in a page opened inside the site. Not a view transition: the browser ignores clicks on everything that takes
 * part in one until it ends.
 */
export function PageFade() {
  const pathname = usePathname();
  const shown = useRef(pathname);
  useLayoutEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // The pinned repositories stay from page to page.
    for (const part of document.querySelectorAll("main > :not(.github-pinned)")) part.animate({ opacity: [0, 1] }, DURATION_MS);
  }, [pathname]);
  return null;
}
