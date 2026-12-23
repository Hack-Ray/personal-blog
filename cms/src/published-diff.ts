import type { DraftContent } from "./api.ts";

const slugs = (taxa: { slug: string }[]) => taxa.map((t) => t.slug).sort().join();

/**
 * What the draft would change on the site, as the labels the editor uses. Taxa compare by slug:
 * a new name reaches published articles without publishing them again.
 */
export function changedFields(published: DraftContent, draft: DraftContent): string[] {
  const changed: [string, boolean][] = [
    ["標題", published.title !== draft.title],
    ["Topic", published.topic.slug !== draft.topic.slug],
    ["Tags", slugs(published.tags) !== slugs(draft.tags)],
    ["系列", published.series?.slug !== draft.series?.slug],
    ["封面圖", published.cover !== draft.cover],
    ["摘要", published.excerpt !== draft.excerpt.trim()],
    ["內文", published.markdown !== draft.markdown],
  ];
  return changed.filter(([, differs]) => differs).map(([label]) => label);
}

export type DiffLine = { kind: "same" | "added" | "removed"; text: string } | { kind: "gap"; lines: number };

const CONTEXT = 2;
// Keeps typing smooth and memory small; beyond it the changed part shows as replaced whole.
const MAX_CELLS = 4_000_000;

/** The lines that differ between two texts, with a little of what is around them. */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.split("\n");
  const b = after.split("\n");
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let end = 0;
  while (end < a.length - start && end < b.length - start && a[a.length - 1 - end] === b[b.length - 1 - end]) end++;
  const same = (text: string): DiffLine => ({ kind: "same", text });
  return withGaps([
    ...a.slice(0, start).map(same),
    ...diffMiddle(a.slice(start, a.length - end), b.slice(start, b.length - end)),
    ...a.slice(a.length - end).map(same),
  ]);
}

function diffMiddle(a: string[], b: string[]): DiffLine[] {
  const removed = (text: string): DiffLine => ({ kind: "removed", text });
  const added = (text: string): DiffLine => ({ kind: "added", text });
  const width = b.length + 1;
  if ((a.length + 1) * width > MAX_CELLS) return [...a.map(removed), ...b.map(added)];
  // common[i * width + j]: the most lines a from i and b from j can share, in order.
  const common = new Uint32Array((a.length + 1) * width);
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i * width + j] =
        a[i] === b[j] ? common[(i + 1) * width + j + 1]! + 1 : Math.max(common[(i + 1) * width + j]!, common[i * width + j + 1]!);
    }
  }
  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      lines.push({ kind: "same", text: a[i]! });
      i++;
      j++;
    } else if (common[(i + 1) * width + j]! >= common[i * width + j + 1]!) lines.push(removed(a[i++]!));
    else lines.push(added(b[j++]!));
  }
  return [...lines, ...a.slice(i).map(removed), ...b.slice(j).map(added)];
}

/** Replaces unchanged lines further than CONTEXT from a change by how many they are. */
function withGaps(lines: DiffLine[]): DiffLine[] {
  const near = new Set<number>();
  lines.forEach((line, i) => {
    if (line.kind !== "same") for (let n = i - CONTEXT; n <= i + CONTEXT; n++) near.add(n);
  });
  const result: DiffLine[] = [];
  lines.forEach((line, i) => {
    const last = result.at(-1);
    if (near.has(i)) result.push(line);
    else if (last?.kind === "gap") last.lines++;
    else result.push({ kind: "gap", lines: 1 });
  });
  return result;
}
