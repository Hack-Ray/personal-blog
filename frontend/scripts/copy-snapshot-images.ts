import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import sharp from "sharp";
import { BANNER_WIDTH, bannerImages, bannerOf, THUMBNAIL_WIDTH, thumbnailOf } from "../src/content/card.ts";
import { type ImageInfo, VARIANT_WIDTHS, variantOf } from "../src/content/responsive-images.ts";
import { IMAGE_SIZES_FILE, loadSiteContent, SITE_DATA_DIR } from "../src/content/load.ts";

const publicDir = join(import.meta.dirname, "..", "public");
const source = join(SITE_DATA_DIR, "images");

rmSync(join(publicDir, "images"), { recursive: true, force: true });
rmSync(join(publicDir, "thumbs"), { recursive: true, force: true });
rmSync(join(publicDir, "banners"), { recursive: true, force: true });
rmSync(join(publicDir, "resized"), { recursive: true, force: true });
rmSync(IMAGE_SIZES_FILE, { force: true });

// sharp reads only the first frame of an animated image.
const writeWebp = (image: string, width: number, to: string) =>
  sharp(join(SITE_DATA_DIR, image)).resize({ width, withoutEnlargement: true }).webp().toFile(join(publicDir, to));

/** Writes the narrower copies that are smaller files than the original, and returns their widths. */
async function writeVariants(image: string, width: number): Promise<number[]> {
  const path = join(SITE_DATA_DIR, image);
  const written: number[] = [];
  for (const w of VARIANT_WIDTHS.filter((v) => v < width)) {
    const copy = await sharp(path).resize({ width: w }).webp().toBuffer();
    if (copy.length >= statSync(path).size) continue;
    writeFileSync(join(publicDir, variantOf(image, w)), copy);
    written.push(w);
  }
  return written;
}

/** 1440 × 2880, a screenshot three or four screens long. */
const AVIF_MAX_PIXELS = 1440 * 2880;

/** Writes AVIF copies and returns their widths; none when AVIF would not make the image itself smaller.
 * Effort 2 is about four times faster than the default, for files up to about 50% larger. An image much taller than a
 * screen would still take tens of seconds on every build, so it keeps only WebP. */
async function writeAvif(image: string, width: number, height: number): Promise<number[]> {
  if (width * height > AVIF_MAX_PIXELS) return [];
  const path = join(SITE_DATA_DIR, image);
  const encode = (w: number) => sharp(path).resize({ width: w }).avif({ effort: 2 }).toBuffer();
  const full = await encode(width);
  if (full.length >= statSync(path).size) return [];
  const widths = [...VARIANT_WIDTHS.filter((v) => v < width), width];
  for (const w of widths) writeFileSync(join(publicDir, variantOf(image, w, "avif")), w === width ? full : await encode(w));
  return widths;
}

const sizes: Record<string, ImageInfo> = {};
if (existsSync(source)) {
  cpSync(source, join(publicDir, "images"), { recursive: true });
  mkdirSync(join(publicDir, "thumbs"));
  mkdirSync(join(publicDir, "resized"));
  for (const name of readdirSync(source)) {
    const { width, height, format, pages } = await sharp(join(source, name)).metadata();
    // An SVG scales by itself, and a copy of an animation would stand still.
    const still = format !== "svg" && (pages ?? 1) === 1;
    const image = `images/${name}`;
    sizes[image] = { width, height, ...(still && { widths: await writeVariants(image, width), avifWidths: await writeAvif(image, width, height) }) };
    const thumb = thumbnailOf(`images/${name}`);
    if (thumb.startsWith("thumbs/")) await writeWebp(`images/${name}`, THUMBNAIL_WIDTH, thumb);
  }
  mkdirSync(join(publicDir, "banners"));
  for (const image of bannerImages(loadSiteContent())) {
    if (!image.endsWith(".svg")) await writeWebp(image, BANNER_WIDTH, bannerOf(image));
  }
}
mkdirSync(dirname(IMAGE_SIZES_FILE), { recursive: true });
writeFileSync(IMAGE_SIZES_FILE, JSON.stringify(sizes));
