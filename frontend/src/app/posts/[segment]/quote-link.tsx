"use client";

import { useEffect, useState } from "react";
import { type TextPoint, textFragment } from "../../../content/text-fragment.ts";

const COPIED_MS = 2000;
const SETTLE_MS = 200;
const LABEL = { idle: "複製這段的連結", copied: "已複製", failed: "複製失敗" };

const elementOf = (node: Node) => (node instanceof Element ? node : node.parentElement!);

/** Whether a link can point at the text there. Notes move after the page has loaded, too late for the browser's jump. */
const quotable = (el: Element) => el.closest(".article-body") !== null && !el.closest(".footnotes");

/** The selection, if it starts in article text outside code, which has its own copy button. */
function selectedRange(): Range | undefined {
  const selection = getSelection();
  if (!selection || selection.isCollapsed || selection.toString().trim() === "") return undefined;
  const range = selection.getRangeAt(0);
  if (elementOf(range.commonAncestorContainer).closest(".code-block, .diagram")) return undefined;
  return quotable(elementOf(range.startContainer)) ? range : undefined;
}

function blockOf(node: Node): Element {
  let el = node.parentElement!;
  while (el !== document.body && /^(inline|contents)/.test(getComputedStyle(el).display)) el = el.parentElement!;
  return el;
}

/** The link to the article text in a range; text after the article is left out. */
function linkTo(range: Range): string | undefined {
  const article = document.querySelector(".article-body")!;
  let earlier = "";
  const blocks: (string | null)[] = [];
  let current: Element | undefined;
  let start: TextPoint | undefined;
  let end: TextPoint | undefined;
  const joined = (text: string, more: string) => (text + more).replace(/[ \t\r\n]+/g, " ").replace(/^ /, "");
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const parent = node.parentElement!;
    if (!article.contains(node)) {
      if (blocks.length > 0) break;
      // Also what is hidden now: the table of contents shows in wider windows.
      if (!parent.closest("script, style")) earlier += `${node.data}\n`;
      continue;
    }
    if (parent.closest("button, .diagram")) {
      blocks.push(null);
      current = undefined;
      continue;
    }
    if (!parent.checkVisibility({ visibilityProperty: true })) continue;
    const block = blockOf(node);
    if (block !== current) blocks.push("");
    current = block;
    const i = blocks.length - 1;
    const before = blocks[i]!;
    if (range.intersectsNode(node) && quotable(parent)) {
      const from = node === range.startContainer ? range.startOffset : 0;
      const to = node === range.endContainer ? range.endOffset : node.length;
      if (to > from) {
        start ??= { block: i, offset: joined(before, node.data.slice(0, from)).length };
        end = { block: i, offset: joined(before, node.data.slice(0, to)).length };
      }
    }
    blocks[i] = joined(before, node.data);
  }
  const fragment = start && end && textFragment(blocks, start, end, earlier);
  return fragment && location.origin + location.pathname + fragment;
}

/** A button under selected article text that copies a link to it. Phones show their own menu there. */
export function QuoteLink() {
  const [spot, setSpot] = useState<{ left: string; top: number }>();
  const [state, setState] = useState<keyof typeof LABEL>("idle");

  useEffect(() => {
    if (!navigator.clipboard || !("fragmentDirective" in document) || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    let timer = 0;
    let selecting = false;
    const settle = () => {
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        const last = selecting ? undefined : [...(selectedRange()?.getClientRects() ?? [])].at(-1);
        if (last) setSpot({ left: `max(${last.right + scrollX}px, 9.5rem)`, top: last.bottom + scrollY });
      }, SETTLE_MS);
    };
    const onChange = () => {
      setSpot(undefined);
      setState("idle");
      settle();
    };
    const onDown = () => (selecting = true);
    const onUp = () => {
      selecting = false;
      settle();
    };
    document.addEventListener("selectionchange", onChange);
    addEventListener("pointerdown", onDown);
    addEventListener("pointerup", onUp);
    addEventListener("pointercancel", onUp);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", onChange);
      removeEventListener("pointerdown", onDown);
      removeEventListener("pointerup", onUp);
      removeEventListener("pointercancel", onUp);
    };
  }, []);

  const onCopy = async () => {
    const range = selectedRange();
    const url = range && linkTo(range);
    try {
      if (!url) throw new Error("nothing to link to");
      await navigator.clipboard.writeText(url);
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState("idle"), COPIED_MS);
  };

  if (!spot) return null;
  return (
    // A press would otherwise clear the selection before the click.
    <button type="button" className="button quote-link" style={spot} aria-live="polite" onMouseDown={(e) => e.preventDefault()} onClick={onCopy}>
      {LABEL[state]}
    </button>
  );
}
