import assert from "node:assert/strict";
import { test } from "node:test";
import { renderMarkdown } from "./markdown.ts";

const img = (info: object) => renderMarkdown("![a](images/abc.webp)", "/blog", { "images/abc.webp": info as never });

test("an article image offers its narrower copies and keeps the original as src", () => {
  const html = img({ width: 1440, height: 900, widths: [480, 800] });
  assert.match(html, /<img src="\/blog\/images\/abc\.webp" alt="a" width="1440" height="900"/);
  assert.ok(html.includes('srcset="/blog/resized/abc-480.webp 480w, /blog/resized/abc-800.webp 800w, /blog/images/abc.webp 1440w"'), html);
  assert.ok(html.includes('sizes="(min-width: 752px) 720px, calc(100vw - 32px)"'), html);
});

test("an image narrower than the column is not asked to fill it", () => {
  assert.ok(img({ width: 600, height: 400, widths: [480] }).includes('sizes="(min-width: 752px) 600px, calc(100vw - 32px)"'));
});

test("an image without copies has no srcset", () => {
  for (const info of [{ width: 300, height: 200 }, { width: 300, height: 200, widths: [] }]) assert.doesNotMatch(img(info), /srcset|sizes/);
});

test("AVIF copies come first in a picture, with the same img as the fallback", () => {
  const info = { width: 1440, height: 900, widths: [480] };
  const html = img({ ...info, avifWidths: [480, 1440] });
  assert.ok(
    html.includes(
      '<picture><source type="image/avif" srcset="/blog/resized/abc-480.avif 480w, /blog/resized/abc-1440.avif 1440w" sizes="(min-width: 752px) 720px, calc(100vw - 32px)"><img src=',
    ),
    html,
  );
  assert.equal(html.replace(/<picture>.*?(<img[^>]*>)<\/picture>/, "$1"), img(info));
  assert.doesNotMatch(img({ ...info, avifWidths: [] }), /<picture>/);
});

test("a wide image asks for a copy as wide as it is shown, and no wider than itself", () => {
  const wide = (width: number) => renderMarkdown('![a](images/abc.webp "wide")', "/blog", { "images/abc.webp": { width, height: 100, widths: [480] } });
  assert.ok(wide(1440).includes('sizes="(min-width: 1004px) 940px, (min-width: 752px) calc(100vw - 64px), calc(100vw - 32px)"'));
  assert.ok(wide(800).includes('sizes="(min-width: 1004px) 800px, '));
});
