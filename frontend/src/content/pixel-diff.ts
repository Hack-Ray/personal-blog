export interface Bitmap {
  width: number;
  height: number;
  /** RGB, three bytes a pixel, row by row. */
  data: Uint8Array;
}

/** Per colour channel, out of 255: only rounding, so that a slightly different background still counts. */
const TOLERANCE = 2;

/** Where two screenshots differ: 1 for each differing pixel of an image as large as both, and how many there are.
 * A pixel that only one of them has counts as different. */
export function pixelDiff(a: Bitmap, b: Bitmap): { width: number; height: number; mask: Uint8Array; changed: number } {
  const width = Math.max(a.width, b.width);
  const height = Math.max(a.height, b.height);
  const mask = new Uint8Array(width * height);
  let changed = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const inBoth = x < a.width && x < b.width && y < a.height && y < b.height;
      const i = (y * a.width + x) * 3;
      const j = (y * b.width + x) * 3;
      if (inBoth && [0, 1, 2].every((c) => Math.abs(a.data[i + c]! - b.data[j + c]!) <= TOLERANCE)) continue;
      mask[y * width + x] = 1;
      changed++;
    }
  }
  return { width, height, mask, changed };
}
