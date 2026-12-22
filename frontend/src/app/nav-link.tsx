"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** A header link that marks itself current on its own page and on every page under `sections`. */
export function NavLink({ href, sections = [], children }: { href: string; sections?: string[]; children: ReactNode }) {
  const pathname = usePathname();
  const current = pathname === href ? "page" : sections.some((s) => pathname.startsWith(s)) || undefined;
  return (
    <Link href={href} aria-current={current}>
      {children}
    </Link>
  );
}
