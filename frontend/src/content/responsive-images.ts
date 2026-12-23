/** Narrower copies the build makes of every still raster image, for phones and small windows. The column is 720px wide. */
export const VARIANT_WIDTHS = [480, 800, 1120];

/** What scripts/copy-snapshot-images.ts found out about one image; `widths` are the narrower copies it wrote. */
export interface ImageInfo {
  width: number;
  height: number;
  widths?: number[];
  /** The widths of the AVIF copies, the image's own included. */
  avifWidths?: number[];
}

/** The site path of a copy of an images/ file, such as "resized/<id>-480.webp". */
export const variantOf = (image: string, width: number, format: "webp" | "avif" = "webp"): string =>
  `resized/${image.slice("images/".length).replace(/\.[^.]+$/, "")}-${width}.${format}`;

/** The widths in `sizes` are the article column's (styles/layout.css) and a wide figure's (styles/article.css), and never more than the image's own. */
const attrs = (srcset: string[], info: ImageInfo, wide: boolean) => {
  const sizes = wide
    ? `(min-width: 1004px) ${Math.min(940, info.width)}px, (min-width: 752px) calc(100vw - 64px)`
    : `(min-width: 752px) ${Math.min(720, info.width)}px`;
  return ` srcset="${srcset.join(", ")}" sizes="${sizes}, calc(100vw - 32px)"`;
};

/** The <img> srcset and sizes attributes, or "" for an image without narrower copies. */
export function responsiveAttrs(image: string, info: ImageInfo, basePath: string, wide = false): string {
  if (!info.widths?.length) return "";
  return attrs([...info.widths.map((w) => `${basePath}/${variantOf(image, w)} ${w}w`), `${basePath}/${image} ${info.width}w`], info, wide);
}

/** The <source> of the AVIF copies, or "" for an image without any. */
export function avifSource(image: string, info: ImageInfo, basePath: string, wide = false): string {
  if (!info.avifWidths?.length) return "";
  return `<source type="image/avif"${attrs(info.avifWidths.map((w) => `${basePath}/${variantOf(image, w, "avif")} ${w}w`), info, wide)}>`;
}
