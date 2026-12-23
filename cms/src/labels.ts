import type { ArticleState, ReleaseStatus } from "./api.ts";

export const STATE_LABEL: Record<ArticleState, string> = {
  draft: "草稿",
  published: "已發布",
  archived: "已封存",
  pending_deletion: "待刪除",
};

export const RELEASE_LABEL: Record<ReleaseStatus, string> = {
  exported: "已匯出",
  push_failed: "push 失敗",
  pushed: "已 push",
  dispatch_failed: "無法啟動部署",
  dispatched: "等待建置",
  building: "建置中",
  deployed: "已上線",
  superseded: "已被較新的發布取代",
  failed: "建置或部署失敗",
};
