import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { openImageCache } from "./image-cache.ts";

function tempDir(t: TestContext): string {
  const dir = mkdtempSync(join(tmpdir(), "image-cache-"));
  t.after(() => rmSync(dir, { recursive: true }));
  return dir;
}

/** Asks for one image and says whether it was encoded or came from the cache. */
async function ask(cache: ReturnType<typeof openImageCache>, source: string, recipe: string): Promise<string> {
  let from = "cache";
  const image = await cache.get(source, recipe, async () => {
    from = "encoder";
    return Buffer.from(`${source} as ${recipe}`);
  });
  assert.equal(image.toString(), `${source} as ${recipe}`);
  return from;
}

test("a later build encodes only a new image, a new recipe or everything after a version change", async (t) => {
  const dir = tempDir(t);
  assert.equal(await ask(openImageCache(dir, "1"), "photo", "webp 480"), "encoder");
  const later = openImageCache(dir, "1");
  assert.equal(await ask(later, "photo", "webp 480"), "cache");
  assert.equal(await ask(later, "photo", "avif 480"), "encoder");
  assert.equal(await ask(later, "other", "webp 480"), "encoder");
  assert.equal(await ask(openImageCache(dir, "2"), "photo", "webp 480"), "encoder");
});

test("prune keeps only what this build used", async (t) => {
  const dir = tempDir(t);
  const first = openImageCache(dir, "1");
  await ask(first, "kept", "webp 480");
  await ask(first, "deleted", "webp 480");
  writeFileSync(join(dir, "half-written.tmp"), "");
  const second = openImageCache(dir, "1");
  await ask(second, "kept", "webp 480");
  second.prune();
  assert.equal(readdirSync(dir).length, 1);
  assert.equal(await ask(openImageCache(dir, "1"), "kept", "webp 480"), "cache");
});

test("a failed encode keeps nothing", async (t) => {
  const dir = tempDir(t);
  await assert.rejects(openImageCache(dir, "1").get("photo", "webp 480", () => Promise.reject(new Error("bad image"))), /bad image/);
  assert.deepEqual(readdirSync(dir), []);
});
