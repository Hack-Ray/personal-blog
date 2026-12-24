import { type RefObject, useEffect } from "react";
import { follow, SOURCE_MARK, scrollPoints } from "../markdown/scroll-points.ts";

/** The marked blocks in a rendered preview: the offset of their Markdown, and their top. */
function previewBlocks(preview: HTMLElement): { offset: number; top: number }[] {
  const zero = preview.getBoundingClientRect().top + preview.clientTop - preview.scrollTop;
  const blocks: { offset: number; top: number }[] = [];
  const walker = document.createTreeWalker(preview, NodeFilter.SHOW_COMMENT);
  while (walker.nextNode()) {
    const mark = walker.currentNode as Comment;
    const offset = SOURCE_MARK.exec(mark.data)?.[1];
    const block = mark.nextElementSibling;
    if (offset && block) blocks.push({ offset: Number(offset), top: block.getBoundingClientRect().top - zero });
  }
  return blocks;
}

const COPIED = ["font", "letterSpacing", "lineHeight", "padding", "tabSize", "overflowWrap", "wordBreak"] as const;

/** The tops of the lines at `offsets`. A textarea does not tell, so a hidden copy with the same line breaks does. */
function lineTops(textarea: HTMLTextAreaElement, offsets: readonly number[]): number[] {
  const copy = document.createElement("div");
  const style = getComputedStyle(textarea);
  for (const property of COPIED) copy.style[property] = style[property];
  Object.assign(copy.style, {
    position: "absolute",
    top: "0",
    visibility: "hidden",
    boxSizing: "border-box",
    width: `${textarea.clientWidth}px`,
    whiteSpace: "pre-wrap",
  });
  const marks = offsets.map((offset, i) => {
    const mark = document.createElement("span");
    copy.append(textarea.value.slice(i === 0 ? 0 : offsets[i - 1], offset), mark);
    return mark;
  });
  copy.append(textarea.value.slice(offsets.at(-1)));
  document.body.append(copy);
  const tops = marks.map((mark) => mark.offsetTop);
  copy.remove();
  return tops;
}

/** Keeps the Markdown pane and the preview at the same part of the article, whichever of them is scrolled. */
export function useScrollSync(source: RefObject<HTMLTextAreaElement | null>, preview: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const text = source.current!;
    const view = preview.current!;
    let measured = { key: "", tops: [] as number[] };
    const points = () => {
      const blocks = previewBlocks(view);
      const offsets = blocks.map((b) => b.offset);
      const key = `${text.clientWidth} ${offsets.join()} ${text.value}`;
      if (key !== measured.key) measured = { key, tops: lineTops(text, offsets) };
      const ends = [text.scrollHeight - text.clientHeight, view.scrollHeight - view.clientHeight] as const;
      return scrollPoints(blocks.map((b, i) => [measured.tops[i]!, b.top]), ends);
    };

    // Moving a pane from here fires its scroll event too, which must not move the other one back.
    const moved = new Map<HTMLElement, number>();
    const move = (pane: HTMLElement, y: number) => {
      const before = pane.scrollTop;
      pane.scrollTop = y;
      if (pane.scrollTop !== before) moved.set(pane, pane.scrollTop);
    };
    const byAuthor = (pane: HTMLElement) => {
      const ours = moved.get(pane) === pane.scrollTop;
      moved.delete(pane);
      return !ours;
    };
    const onSource = () => byAuthor(text) && move(view, follow(points(), text.scrollTop));
    const onPreview = () =>
      byAuthor(view) && move(text, follow(points().map(([a, b]) => [b, a] as const), view.scrollTop));
    text.addEventListener("scroll", onSource);
    view.addEventListener("scroll", onPreview);
    return () => {
      text.removeEventListener("scroll", onSource);
      view.removeEventListener("scroll", onPreview);
    };
  }, [source, preview]);
}
