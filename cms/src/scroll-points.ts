/** A place in the Markdown pane and the same place in the preview, both as scroll positions. */
export type Point = readonly [source: number, preview: number];

/** The places both panes can scroll to, in order, from both at the top to both at the end. */
export function scrollPoints(blocks: readonly Point[], [sourceEnd, previewEnd]: Point): Point[] {
  const points: Point[] = [[0, 0]];
  for (const [source, preview] of blocks) {
    const [lastSource, lastPreview] = points.at(-1)!;
    if (source > lastSource && preview > lastPreview && source < sourceEnd && preview < previewEnd) points.push([source, preview]);
  }
  return [...points, [sourceEnd, previewEnd]];
}

/** Where the preview belongs when the Markdown pane is at `y`: on the line between the nearest points. */
export function follow(points: readonly Point[], y: number): number {
  const next = points.findIndex(([source]) => source > y);
  if (next <= 0) return next === 0 ? points[0]![1] : points.at(-1)![1];
  const [fromSource, fromPreview] = points[next - 1]!;
  const [toSource, toPreview] = points[next]!;
  return fromPreview + ((y - fromSource) / (toSource - fromSource)) * (toPreview - fromPreview);
}

// A comment changes neither the look nor the CSS selectors of the preview.
export const SOURCE_MARK = /^at:(\d+)$/;
export const sourceMark = (offset: number) => `<!--at:${offset}-->`;
