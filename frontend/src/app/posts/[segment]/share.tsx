"use client";

import { type MouseEvent, useEffect, useState } from "react";
import { shareLinks } from "../../../content/share.ts";
import { BRAND_ICONS } from "../../brand-icons.ts";
import { Icon } from "../../site-icon.tsx";

const COPIED_MS = 2000;

type Copy = "idle" | "copied" | "failed";
const COPY_LABEL: Record<Copy, string> = { idle: "複製連結", copied: "已複製", failed: "複製失敗" };

/** Phones get the system share sheet; a desktop's own share menu is easy to miss, so it keeps copy. */
type Extra = "sheet" | "copy" | "none";

const pickExtra = (): Extra =>
  typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches ? "sheet" : navigator.clipboard ? "copy" : "none";

export function Share({ url, title, label = "分享這篇文章" }: { url: string; title: string; label?: string }) {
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
    <section className="share" aria-label={label}>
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
          <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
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
          <Icon name="share" />
        </button>
      )}
      {extra === "copy" && (
        <button type="button" className="icon-button" onClick={onCopy} aria-label={COPY_LABEL[copy]} title={COPY_LABEL[copy]}>
          <Icon name={copy === "copied" ? "check" : "link"} />
        </button>
      )}
      <span className="share-status" aria-live="polite">
        {copy === "idle" ? "" : COPY_LABEL[copy]}
      </span>
    </section>
  );
}
