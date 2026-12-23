"use client";

import { type KeyboardEvent, type MouseEvent, useEffect, useRef, useState } from "react";

const COPIED_MS = 2000;

/** The image or diagram at an element, unless a link leads elsewhere from it. */
function zoomable(el: EventTarget): HTMLElement | null {
  if (!(el instanceof Element) || el.closest("a")) return null;
  return el instanceof HTMLImageElement ? el : el.closest<HTMLElement>(".diagram");
}

type Zoomed = { alt: string } & ({ src: string } | { svg: string });

// How much larger than drawn a diagram may get when the screen has room.
const DIAGRAM_MAX_SCALE = 2;

/** The diagram in the active theme as markup of its own: as large as fits the screen, but never smaller than drawn. */
function diagramMarkup(diagram: HTMLElement): string {
  const shown = [...diagram.querySelectorAll("svg")].find((svg) => svg.checkVisibility());
  if (!shown) return "";
  const svg = shown.cloneNode(true) as SVGSVGElement;
  const { width, height } = shown.viewBox.baseVal;
  const fit = Math.min((innerWidth * 0.9) / width, (innerHeight * 0.8) / height);
  svg.setAttribute("width", String(width * Math.min(Math.max(fit, 1), DIAGRAM_MAX_SCALE)));
  svg.removeAttribute("height");
  svg.style.maxWidth = "none";
  return svg.outerHTML;
}

/** Copies the text, then shows the result for a moment: as the label's text, and as data-copy for the button's icon. */
async function copy(text: string, control: HTMLElement, label: HTMLElement = control) {
  const idle = (label.dataset.idle ??= label.textContent);
  try {
    await navigator.clipboard.writeText(text);
    control.dataset.copy = "done";
    label.textContent = "已複製";
  } catch {
    control.dataset.copy = "failed";
    label.textContent = "複製失敗";
  }
  setTimeout(() => {
    delete control.dataset.copy;
    label.textContent = idle;
  }, COPIED_MS);
}

function setFolded(block: Element | null, folded: boolean) {
  const button = block?.querySelector<HTMLButtonElement>(".unfold-code");
  if (!block || !button) return;
  button.dataset.idle ??= button.textContent;
  button.setAttribute("aria-expanded", String(!folded));
  button.textContent = folded ? button.dataset.idle : "收合";
  if (folded) block.querySelector("pre")!.scrollTop = 0;
}

/** Rendered article HTML with copy and unfold buttons on code blocks, copyable heading links and images and diagrams that enlarge. */
export function ArticleBody({ html }: { html: string }) {
  const body = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [zoomed, setZoomed] = useState<Zoomed>();

  useEffect(() => {
    if (!navigator.clipboard) return;
    body.current?.querySelectorAll<HTMLButtonElement>(".copy-code").forEach((b) => (b.hidden = false));
  }, [html]);

  // Finding text on the page can scroll inside a folded block; it opens, so the match is not half hidden.
  useEffect(() => {
    const el = body.current;
    const unfoldScrolled = (pre: HTMLElement) => {
      const { scrollTop } = pre;
      if (scrollTop === 0) return;
      setFolded(pre.closest(".code-block.long"), false);
      // What was scrolled to inside the block is now that much further down the page.
      scrollBy({ top: scrollTop - pre.scrollTop, behavior: "instant" });
    };
    const onScroll = (e: Event) => unfoldScrolled(e.target as HTMLElement);
    // A link to a piece of text has already scrolled before this runs.
    el?.querySelectorAll<HTMLElement>(".code-block.long pre").forEach(unfoldScrolled);
    el?.addEventListener("scroll", onScroll, true);
    return () => el?.removeEventListener("scroll", onScroll, true);
  }, [html]);

  // Images and diagrams open from the keyboard as well as by clicking.
  useEffect(() => {
    body.current?.querySelectorAll<HTMLElement>(".diagram").forEach((diagram) => {
      diagram.tabIndex = 0;
      diagram.setAttribute("role", "button");
      diagram.setAttribute("aria-label", `放大圖表：${diagram.querySelector("svg")?.getAttribute("aria-label") ?? ""}`);
    });
    body.current?.querySelectorAll("img").forEach((img) => {
      if (!zoomable(img)) return;
      img.tabIndex = 0;
      img.setAttribute("role", "button");
      img.setAttribute("aria-label", `放大圖片${img.alt ? `：${img.alt}` : ""}`);
    });
  }, [html]);

  useEffect(() => {
    if (zoomed) dialog.current?.showModal();
  }, [zoomed]);

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const button = target.closest<HTMLButtonElement>(".copy-code");
    if (button) {
      copy(button.closest(".code-block")?.querySelector("pre")?.textContent ?? "", button, button.querySelector("span")!);
      return;
    }
    const unfold = target.closest<HTMLButtonElement>(".unfold-code");
    if (unfold) {
      const block = unfold.closest(".code-block")!;
      const fold = unfold.getAttribute("aria-expanded") === "true";
      setFolded(block, fold);
      // Folding takes away the lines above the button.
      if (fold) block.scrollIntoView({ block: "nearest" });
      return;
    }
    // The link also works as usual, so the address bar shows the section's URL when copying isn't possible.
    const headingLink = target.closest<HTMLAnchorElement>(".heading-link");
    if (headingLink) {
      if (navigator.clipboard) copy(location.origin + location.pathname + headingLink.hash, headingLink);
      return;
    }
    zoom(zoomable(target));
  };

  // An image's src is the original; currentSrc may be a narrower copy.
  const zoom = (el: HTMLElement | null) => {
    if (el instanceof HTMLImageElement) setZoomed({ src: el.src, alt: el.alt });
    else if (el) setZoomed({ svg: diagramMarkup(el), alt: el.querySelector("svg")?.getAttribute("aria-label") ?? "" });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if ((e.key === "Enter" || e.key === " ") && zoomable(e.target)) {
      e.preventDefault();
      zoom(zoomable(e.target));
    }
  };

  return (
    <>
      {/* Markdown comes only from the site author through the CMS. */}
      <div ref={body} className="article-body" onClick={onClick} onKeyDown={onKeyDown} dangerouslySetInnerHTML={{ __html: html }} />
      {zoomed && (
        <dialog
          ref={dialog}
          className="image-zoom"
          aria-label={zoomed.alt || "放大圖片"}
          onClick={() => dialog.current?.close()}
        >
          {"src" in zoomed ? (
            <img src={zoomed.src} alt={zoomed.alt} />
          ) : (
            <div className="zoomed-diagram" tabIndex={0} role="group" aria-label={zoomed.alt} dangerouslySetInnerHTML={{ __html: zoomed.svg }} />
          )}
          <p>點一下或按 Esc 關閉</p>
        </dialog>
      )}
    </>
  );
}
