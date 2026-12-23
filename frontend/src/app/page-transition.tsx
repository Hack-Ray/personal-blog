"use client";

import { usePathname } from "next/navigation";
import { type ReactNode, ViewTransition } from "react";

/**
 * Fades from one page to the next. The key makes a new path a new element: an updated one would slide from the old
 * scroll position to the top. A change within a page, such as a search's results, doesn't fade.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition key={usePathname()} enter="page" exit="page" default="none">
      {children}
    </ViewTransition>
  );
}
