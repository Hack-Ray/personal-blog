import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { BANNER_WIDTH, bannerOf, coverOf, THUMBNAIL_WIDTH, thumbnailOf } from "../src/content/card.ts";
import { IMAGE_SIZES_FILE, loadSiteContent, SITE_DATA_DIR } from "../src/content/load.ts";
import { pinned } from "../src/content/queries.ts";

const publicDir = join(import.meta.dirname, "..", "public");
const source = join(SITE_DATA_DIR, "images");

rmSync(join(publicDir, "images"), { recursive: true, force: true });
rmSync(join(publicDir, "thumbs"), { recursive: true, force: true });
rmSync(join(publicDir, "banners"), { recursive: true, force: true });
rmSync(IMAGE_SIZES_FILE, { force: true });

// sharp reads only the first frame of an animated image.
const writeWebp = (image: string, width: number, to: string) =>
  sharp(join(SITE_DATA_DIR, image)).resize({ width, withoutEnlargement: true }).webp().toFile(join(publicDir, to));

const sizes: Record<string, { width: number; height: number }> = {};
if (existsSync(source)) {
  cpSync(source, join(publicDir, "images"), { recursive: true });
  mkdirSync(join(publicDir, "thumbs"));
  for (const name of readdirSync(source)) {
    const { width, height } = await sharp(join(source, name)).metadata();
    sizes[`images/${name}`] = { width, height };
    const thumb = thumbnailOf(`images/${name}`);
    if (thumb.startsWith("thumbs/")) await writeWebp(`images/${name}`, THUMBNAIL_WIDTH, thumb);
  }
  mkdirSync(join(publicDir, "banners"));
  for (const image of new Set(pinned(loadSiteContent()).map(coverOf))) {
    if (image && !image.endsWith(".svg")) await writeWebp(image, BANNER_WIDTH, bannerOf(image));
  }
}
mkdirSync(dirname(IMAGE_SIZES_FILE), { recursive: true });
writeFileSync(IMAGE_SIZES_FILE, JSON.stringify(sizes));
