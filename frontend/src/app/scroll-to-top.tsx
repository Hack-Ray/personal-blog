"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";

/**
 * Starts a page opened from a link at its top. Next.js leaves the scroll position alone when the new page's
 * top is inside the window, but there it can be hidden under the sticky nav. Next.js would allow for
 * scroll-padding on html, which can't be used: see scroll-margin-top in styles/base.css.
 */
export function ScrollToTop() {
  const pathname = usePathname();
  const shown = useRef(pathname);
  const url = useRef("");
  const restoring = useRef(false);

  useEffect(() => {
    url.current = location.pathname;
  }, [pathname]);

  // Back and forward keep the position that the browser restores.
  useEffect(() => {
    const onPop = () => {
      restoring.current = location.pathname !== url.current;
    };
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, []);

  useLayoutEffect(() => {
    if (shown.current === pathname) return;
    shown.current = pathname;
    if (!restoring.current && !location.hash) scrollTo(0, 0);
    restoring.current = false;
  }, [pathname]);

  return null;
}
