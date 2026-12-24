import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { dirname, join } from "node:path";
import sharp, { type Sharp } from "sharp";
import { BANNER_WIDTH, bannerImages, bannerOf, THUMBNAIL_WIDTH, thumbnailOf } from "../src/content/card.ts";
import { openImageCache, sha256 } from "../src/tooling/image-cache.ts";
import { type ImageInfo, VARIANT_WIDTHS, variantOf } from "../src/content/responsive-images.ts";
import { IMAGE_SIZES_FILE, loadSiteContent, SITE_DATA_DIR } from "../src/content/load.ts";
import { eachOf } from "./pool.ts";

const publicDir = join(import.meta.dirname, "..", "public");
const source = join(SITE_DATA_DIR, "images");

for (const dir of ["images", "thumbs", "banners", "resized"]) rmSync(join(publicDir, dir), { recursive: true, force: true });
rmSync(IMAGE_SIZES_FILE, { force: true });

// A change to this file or to sharp makes every copy again.
const cache = openImageCache(
  join(dirname(IMAGE_SIZES_FILE), "image-cache"),
  JSON.stringify([sha256(readFileSync(import.meta.filename)), sharp.versions, process.arch]),
);

type Encode = (recipe: string, make: (image: Sharp) => Sharp) => Promise<Buffer>;

function encoderOf(image: string, original: Buffer): Encode {
  const source = sha256(original);
  // sharp reads only the first frame of an animated image.
  return (recipe, make) => cache.get(source, recipe, () => make(sharp(join(SITE_DATA_DIR, image))).toBuffer());
}

const writeWebp = async (encode: Encode, width: number, to: string) =>
  writeFileSync(
    join(publicDir, to),
    await encode(`webp at most ${width}`, (image) => image.resize({ width, withoutEnlargement: true }).webp()),
  );

/** Writes the narrower copies that are smaller files than the original, and returns their widths. */
async function writeVariants(encode: Encode, image: string, width: number, size: number): Promise<number[]> {
  const written: number[] = [];
  for (const w of VARIANT_WIDTHS.filter((v) => v < width)) {
    const copy = await encode(`webp ${w}`, (original) => original.resize({ width: w }).webp());
    if (copy.length >= size) continue;
    writeFileSync(join(publicDir, variantOf(image, w)), copy);
    written.push(w);
  }
  return written;
}

/** 1440 × 2880, a screenshot three or four screens long. */
const AVIF_MAX_PIXELS = 1440 * 2880;

/** Writes AVIF copies and returns their widths; none when AVIF would not make the image itself smaller.
 * Effort 2 is about four times faster than the default, for files up to about 50% larger. An image much taller than a
 * screen would still take tens of seconds, so it keeps only WebP. */
async function writeAvif(encode: Encode, image: string, width: number, height: number, size: number): Promise<number[]> {
  if (width * height > AVIF_MAX_PIXELS) return [];
  const avif = (w: number) => encode(`avif ${w}`, (original) => original.resize({ width: w }).avif({ effort: 2 }));
  const full = await avif(width);
  if (full.length >= size) return [];
  const widths = [...VARIANT_WIDTHS.filter((v) => v < width), width];
  for (const w of widths) writeFileSync(join(publicDir, variantOf(image, w, "avif")), w === width ? full : await avif(w));
  return widths;
}

// One image mostly keeps one core busy, so the images run side by side.
const CONCURRENCY = availableParallelism();

const sizes: Record<string, ImageInfo> = {};
if (existsSync(source)) {
  cpSync(source, join(publicDir, "images"), { recursive: true });
  mkdirSync(join(publicDir, "thumbs"));
  mkdirSync(join(publicDir, "resized"));
  mkdirSync(join(publicDir, "banners"));
  await eachOf(readdirSync(source), CONCURRENCY, async (name) => {
    const original = readFileSync(join(source, name));
    const { width, height, format, pages } = await sharp(original).metadata();
    // An SVG scales by itself, and a copy of an animation would stand still.
    const still = format !== "svg" && (pages ?? 1) === 1;
    const image = `images/${name}`;
    const encode = encoderOf(image, original);
    sizes[image] = {
      width,
      height,
      ...(still && {
        widths: await writeVariants(encode, image, width, original.length),
        avifWidths: await writeAvif(encode, image, width, height, original.length),
      }),
    };
    const thumb = thumbnailOf(image);
    if (thumb.startsWith("thumbs/")) await writeWebp(encode, THUMBNAIL_WIDTH, thumb);
  });
  await eachOf(bannerImages(loadSiteContent()), CONCURRENCY, async (image) => {
    if (!image.endsWith(".svg")) await writeWebp(encoderOf(image, readFileSync(join(SITE_DATA_DIR, image))), BANNER_WIDTH, bannerOf(image));
  });
}
cache.prune();
mkdirSync(dirname(IMAGE_SIZES_FILE), { recursive: true });
writeFileSync(IMAGE_SIZES_FILE, JSON.stringify(sizes));
