import Link from "next/link";
import type { ReactNode } from "react";

/** What a list shows before it has anything: a drawing, what is missing, and where to go instead. */
export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty-state">
      <svg viewBox="0 0 120 90" width="120" height="90" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M34 12h38l14 14v52H34z" />
        <path d="M72 12v14h14" />
        <path d="M44 40h32M44 50h32M44 60h18" strokeDasharray="2 6" />
        <path d="M100 30v10M95 35h10M18 52v8M14 56h8" />
      </svg>
      <p className="empty-state-title">{title}</p>
      <p>{children}</p>
    </div>
  );
}

export function NoArticles() {
  return (
    <EmptyState title="還沒有任何文章">
      第一篇文章發布後會出現在這裡。想先認識作者，可以看<Link href="/about/">關於頁</Link>。
    </EmptyState>
  );
}
