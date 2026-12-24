import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const sha256 = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");

/** Keeps encoded images between builds, so a build encodes only what is new. `version` names everything besides the
 * source and the recipe that decides the bytes, such as the encoder's version. */
export function openImageCache(dir: string, version: string) {
  const used = new Set<string>();
  mkdirSync(dir, { recursive: true });
  return {
    /** The copy of the image whose bytes hash to `source`, made as `recipe` says. `encode` runs only without a kept copy. */
    async get(source: string, recipe: string, encode: () => Promise<Buffer>): Promise<Buffer> {
      const name = sha256(JSON.stringify([version, recipe, source]));
      const path = join(dir, name);
      used.add(name);
      try {
        return readFileSync(path);
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      }
      const image = await encode();
      // A build stopped halfway through a write must not leave half an image under the real name.
      writeFileSync(`${path}.tmp`, image);
      renameSync(`${path}.tmp`, path);
      return image;
    },
    /** Deletes the copies nothing asked for since the cache was opened. */
    prune() {
      for (const name of readdirSync(dir)) if (!used.has(name)) rmSync(join(dir, name));
    },
  };
}
