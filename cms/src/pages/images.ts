import type { ImagePlace, ImageUsage } from "../api.ts";

export const imageDate = new Intl.DateTimeFormat("zh-TW", { dateStyle: "medium" });

export const isUnused = (image: ImageUsage) => image.articles.length === 0 && image.profile.length === 0;

export const PROFILE_LABEL: Record<ImageUsage["profile"][number], string> = { intro: "自我介紹", now: "最近在做的事", avatar: "頭像", project: "作品封面圖" };

/** Says where an article still has an image its current draft dropped; "" while the draft has it. */
export function olderPlacesLabel(places: ImagePlace[]): string {
  if (places.includes("draft")) return "";
  const names = [places.includes("published") && "已發布版本", places.includes("snapshot") && "草稿快照"].filter(Boolean);
  return `只在${names.join("與")}`;
}

export function unusedNote(deleteAfter: string | null): string {
  return deleteAfter ? `未使用，${imageDate.format(new Date(deleteAfter))}之後自動刪除` : "未使用，下次清理時開始計算 7 天";
}
