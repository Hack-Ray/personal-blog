"use client";

import { useEffect, useRef } from "react";
import { giscusTheme, readTheme } from "../../../theme.ts";

// next.config.ts inlines these at build time; deploy.yml takes them from repository variables.
const GISCUS = {
  repo: process.env.GISCUS_REPO ?? "",
  repoId: process.env.GISCUS_REPO_ID ?? "",
  category: process.env.GISCUS_CATEGORY ?? "",
  categoryId: process.env.GISCUS_CATEGORY_ID ?? "",
};

/**
 * giscus thread keyed by docId, so a new title, domain or basePath keeps the same discussion.
 * Its script loads once the reader scrolls near the comments.
 */
export function Comments({ docId }: { docId: string }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = ref.current;
    if (!container) return;
    const load = () => {
      observer.disconnect();
      const script = document.createElement("script");
      Object.entries({
        src: "https://giscus.app/client.js",
        "data-repo": GISCUS.repo,
        "data-repo-id": GISCUS.repoId,
        "data-category": GISCUS.category,
        "data-category-id": GISCUS.categoryId,
        "data-mapping": "specific",
        "data-term": docId,
        "data-strict": "1",
        "data-reactions-enabled": "1",
        "data-emit-metadata": "0",
        "data-input-position": "top",
        "data-theme": giscusTheme(readTheme()),
        "data-lang": "zh-TW",
        "data-loading": "lazy",
        crossorigin: "anonymous",
      }).forEach(([k, v]) => script.setAttribute(k, v));
      script.async = true;
      container.replaceChildren(script);
    };
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) load();
      },
      { rootMargin: "800px 0px" },
    );
    // Signing in returns here with a session in the address, which only the giscus script takes out again.
    if (new URLSearchParams(location.search).has("giscus")) load();
    else observer.observe(container);
    return () => {
      observer.disconnect();
      container.replaceChildren();
    };
  }, [docId]);

  if (!GISCUS.repoId || !GISCUS.categoryId) return null;
  return (
    <section className="comments" aria-label="留言">
      <p className="meta">有問題或想補充？歡迎用 GitHub 帳號留言。</p>
      <div ref={ref} />
    </section>
  );
}
