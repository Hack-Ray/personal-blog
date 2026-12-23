"use client";

import { type MouseEvent, useEffect, useState } from "react";
import { shareLinks } from "../../../content/share.ts";
import { BRAND_ICONS } from "../../brand-icons.ts";

const COPIED_MS = 2000;

type Copy = "idle" | "copied" | "failed";
const COPY_LABEL: Record<Copy, string> = { idle: "複製連結", copied: "已複製", failed: "複製失敗" };

/** Phones get the system share sheet; a desktop's own share menu is easy to miss, so it keeps copy. */
type Extra = "sheet" | "copy" | "none";

const pickExtra = (): Extra =>
  typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches ? "sheet" : navigator.clipboard ? "copy" : "none";

export function Share({ url, title }: { url: string; title: string }) {
  const [extra, setExtra] = useState<Extra>("none");
  const [copy, setCopy] = useState<Copy>("idle");

  useEffect(() => setExtra(pickExtra()), []);

  const onCopy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
    setTimeout(() => setCopy("idle"), COPIED_MS);
  };

  // On phones the Facebook app claims facebook.com links and drops the sharer's URL,
  // so the Facebook button opens the share sheet there too.
  const onFacebook = (e: MouseEvent<HTMLAnchorElement>) => {
    if (extra !== "sheet") return;
    e.preventDefault();
    const sharer = e.currentTarget.href;
    navigator.share({ url, title }).catch((err) => {
      if (err.name !== "AbortError") open(sharer, "_blank", "noopener");
    });
  };

  return (
    <section className="share" aria-label="分享這篇文章">
      <span className="meta">分享</span>
      {shareLinks(url, title).map((l) => (
        <a
          key={l.name}
          className="icon-button"
          href={l.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`分享到 ${l.name}`}
          title={l.name}
          onClick={l.name === "Facebook" ? onFacebook : undefined}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d={BRAND_ICONS[l.name]} />
          </svg>
        </a>
      ))}
      {extra === "sheet" && (
        <button
          type="button"
          className="icon-button"
          onClick={() =>
            navigator.share({ url, title }).catch((err) => {
              if (err.name !== "AbortError" && navigator.clipboard) onCopy();
            })
          }
          aria-label="更多分享方式"
          title="更多分享方式"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true" className="stroke">
            <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
            <path d="m16 6-4-4-4 4" />
            <path d="M12 2v13" />
          </svg>
        </button>
      )}
      {extra === "copy" && (
        <button type="button" className="icon-button" onClick={onCopy} aria-label={COPY_LABEL[copy]} title={COPY_LABEL[copy]}>
          <svg viewBox="0 0 24 24" aria-hidden="true" className="stroke">
            {copy === "copied" ? (
              <path d="M20 6 9 17l-5-5" />
            ) : (
              <>
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
              </>
            )}
          </svg>
        </button>
      )}
      <span className="share-status" aria-live="polite">
        {copy === "idle" ? "" : COPY_LABEL[copy]}
      </span>
    </section>
  );
}
