import assert from "node:assert/strict";
import { test } from "node:test";
import { type Bitmap, pixelDiff } from "./pixel-diff.ts";

const image = (width: number, ...greys: number[]): Bitmap => ({
  width,
  height: greys.length / width,
  data: Uint8Array.from(greys.flatMap((g) => [g, g, g])),
});

test("identical images and rounding do not count, a slightly different shade does", () => {
  assert.equal(pixelDiff(image(2, 0, 100, 200, 255), image(2, 0, 100, 200, 255)).changed, 0);
  assert.equal(pixelDiff(image(2, 0, 100), image(2, 2, 98)).changed, 0);
  assert.equal(pixelDiff(image(2, 255, 255), image(2, 250, 250)).changed, 2);
});

test("a changed pixel is marked where it is", () => {
  const d = pixelDiff(image(2, 0, 0, 0, 0), image(2, 0, 0, 0, 255));
  assert.deepEqual([...d.mask], [0, 0, 0, 1]);
  assert.equal(d.changed, 1);
});

test("a change in one colour channel counts", () => {
  assert.equal(pixelDiff(image(1, 0), { width: 1, height: 1, data: Uint8Array.from([0, 0, 200]) }).changed, 1);
});

test("rows that only one image has count as changed", () => {
  const d = pixelDiff(image(2, 5, 5), image(2, 5, 5, 5, 5));
  assert.deepEqual([d.width, d.height, d.changed], [2, 2, 2]);
  assert.deepEqual([...d.mask], [0, 0, 1, 1]);
});
