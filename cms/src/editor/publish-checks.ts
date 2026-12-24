import type { DraftContent } from "../api.ts";
import { walkArticle } from "../markdown/article-syntax.ts";
import { leftoverHints } from "../articles/article-templates.ts";
import { imageIds } from "./cover.ts";
import { emptyAltCount } from "./image-alt.ts";
import { wordCount } from "../markdown/reading.ts";
import { blockedUrls } from "../markdown/url-policy.ts";

// Share previews and search results cut titles around this length.
const TITLE_LIMIT = 60;
// The length at which the site cuts an excerpt it makes itself (frontend/src/content/summary.ts).
const EXCERPT_LIMIT = 120;
// A shorter article reads well without subheadings.
const HEADINGS_FROM = 500;

/** Things worth a second look before publishing; none of them blocks it. */
export function prePublishWarnings(content: DraftContent): string[] {
  let insecure = 0;
  let html = 0;
  let subheadings = 0;
  walkArticle(content.markdown, (token) => {
    // http: images are not allowed at all; urlProblems reports them.
    if (token.type === "link" && token.href.startsWith("http://")) insecure++;
    if (token.type === "html") html++;
    if (token.type === "heading" && token.depth > 1) subheadings++;
  });
  const noAlt = emptyAltCount(content.markdown);
  const hints = leftoverHints(content.markdown);
  const warnings: string[] = [];
  if (content.tags.length === 0) warnings.push("沒有任何 Tag");
  if (noAlt > 0) warnings.push(`${noAlt} 張圖片沒有替代文字（![這裡](…)），圖片也就沒有圖說`);
  if ([...content.title.trim()].length > TITLE_LIMIT) warnings.push(`標題超過 ${TITLE_LIMIT} 字，分享預覽可能被截斷`);
  const excerpt = [...content.excerpt.trim()].length;
  if (excerpt === 0) warnings.push("沒有摘要，列表、搜尋結果與分享預覽會用文章開頭");
  if (excerpt > EXCERPT_LIMIT) warnings.push(`摘要超過 ${EXCERPT_LIMIT} 字，搜尋結果與分享預覽可能被截斷`);
  if (subheadings === 0 && wordCount(content.markdown) > HEADINGS_FROM) warnings.push(`超過 ${HEADINGS_FROM} 字但沒有任何小標題（## 標題）`);
  if (insecure > 0) warnings.push(`${insecure} 個連結使用不安全的 http://`);
  if (html > 0) warnings.push("這篇文章含有原始 HTML，發布後會顯示成純文字");
  if (/\bTODO\b/.test(content.markdown)) warnings.push("內文還有 TODO");
  if (hints > 0) warnings.push(`內文還有 ${hints} 行範本的提示文字`);
  if (content.cover && !imageIds(content.markdown).includes(content.cover)) warnings.push("封面圖已不在文章中，發布會失敗");
  return warnings;
}

export const URL_POLICY = "連結只能用 https、http、mailto、# 或相對路徑，圖片只能用 images/ 或 https";

/** URLs the site build would reject, as messages; publishing waits until they are fixed. */
export function urlProblems(markdown: string): string[] {
  return blockedUrls(markdown).map((url) => `不允許的網址：${url}`);
}
