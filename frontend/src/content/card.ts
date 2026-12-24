import type { Profile, PublishedArticle, SiteContent, Taxon } from "./model.ts";
import { imagePaths } from "./parse.ts";
import { pinned, published } from "./queries.ts";
import { summary } from "./summary.ts";

/** The excerpt for lists, meta descriptions and the feed. */
export const excerptOf = (a: PublishedArticle): string => a.excerpt ?? summary(a.markdown);

// Finding an image parses the whole article, and every list an article is in asks for it.
const firstImages = new WeakMap<PublishedArticle, { image: string | undefined }>();

function firstImageOf(a: PublishedArticle): string | undefined {
  let found = firstImages.get(a);
  if (!found) firstImages.set(a, (found = { image: imagePaths(a.markdown)[0] }));
  return found.image;
}

/** The images/ path for list thumbnails and share previews, if the article has an image. */
export const coverOf = (a: PublishedArticle): string | undefined => a.cover ?? firstImageOf(a);

/** The cover to show above the text: only one the author chose, and not when the text opens with that image anyway. */
export const headerCoverOf = (a: PublishedArticle): string | undefined =>
  /^\s*\[?!\[/.test(a.markdown) && firstImageOf(a) === a.cover ? undefined : a.cover;

/** The hue, in degrees, that stands for a topic: always the same one, whatever other topics there are. */
export const hueOf = (topic: Taxon): number => [...topic.slug].reduce((hash, c) => (hash * 31 + c.codePointAt(0)!) % 360, 0);

/** The first letter or digit of a title, as a capital. */
export const initialOf = (title: string): string => /[\p{L}\p{N}]/u.exec(title)?.[0].toUpperCase() ?? "";

/** Twice the 350px or so of a home page card, for sharp screens. */
export const THUMBNAIL_WIDTH = 704;

/**
 * The build writes a THUMBNAIL_WIDTH-wide WebP of every raster image to
 * thumbs/ (scripts/copy-snapshot-images.ts); SVGs scale, so they are used as is.
 */
export const thumbnailOf = (image: string): string => webpIn("thumbs", image);

/** The author's picture as a site path: the avatar set in the CMS, or the site icon. */
export const authorImageOf = (profile: Profile): string => (profile.avatar ? thumbnailOf(profile.avatar) : "icon.svg");

/** Twice the 720px content column, for sharp screens. */
export const BANNER_WIDTH = 1440;

/** Like thumbnailOf, but BANNER_WIDTH wide, and written only for bannerImages. */
export const bannerOf = (image: string): string => webpIn("banners", image);

/** The images shown as banners: on pinned cards and at the top of article pages. */
export const bannerImages = (content: SiteContent): string[] => [
  ...new Set([...pinned(content).map(coverOf), ...published(content).map(headerCoverOf)].filter((image) => image !== undefined)),
];

const webpIn = (dir: string, image: string): string =>
  image.endsWith(".svg") ? image : `${dir}/${image.slice("images/".length).replace(/\.[^.]+$/, "")}.webp`;

const DESCRIPTION_TITLES = 3;

/** The meta description of a topic, tag or series page, such as "Backend 主題的 3 篇文章：〈A〉、〈B〉、〈C〉。"; `articles` is in the page's order. */
export const taxonDescription = (label: string, articles: PublishedArticle[]): string =>
  `${label}的 ${articles.length} 篇文章：${articles
    .slice(0, DESCRIPTION_TITLES)
    .map((a) => `〈${a.title}〉`)
    .join("、")}。`;
