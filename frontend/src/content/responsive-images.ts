/** Narrower copies the build makes of every still raster image, for phones and small windows. The column is 720px wide. */
export const VARIANT_WIDTHS = [480, 800, 1120];

/** What scripts/copy-snapshot-images.ts found out about one image; `widths` are the narrower copies it wrote. */
export interface ImageInfo {
  width: number;
  height: number;
  widths?: number[];
}

/** The site path of a copy of an images/ file, such as "resized/<id>-480.webp". */
export const variantOf = (image: string, width: number): string =>
  `resized/${image.slice("images/".length).replace(/\.[^.]+$/, "")}-${width}.webp`;

/** The srcset and sizes attributes, or "" for an image without copies. The width in `sizes` is the article column's
 * (main in globals.css), and never more than the image's own. */
export function responsiveAttrs(image: string, info: ImageInfo, basePath: string): string {
  if (!info.widths?.length) return "";
  const srcset = [...info.widths.map((w) => `${basePath}/${variantOf(image, w)} ${w}w`), `${basePath}/${image} ${info.width}w`];
  return ` srcset="${srcset.join(", ")}" sizes="(min-width: 752px) ${Math.min(720, info.width)}px, calc(100vw - 32px)"`;
}
