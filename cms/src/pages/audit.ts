import type { AuditEntry } from "../api.ts";

const TAXON: Record<string, string> = { topics: "Topic", tags: "Tag", series: "系列" };

/** What a request does, by method and path below /api. The first group is the article's id or the taxon's kind. */
const ACTIONS: [method: string, path: RegExp, label: string][] = [
  ["POST", /^\/articles$/, "新增文章"],
  ["PUT", /^\/articles\/(\w+)\/draft$/, "儲存草稿"],
  ["POST", /^\/articles\/(\w+)\/publish$/, "發布文章"],
  ["PUT", /^\/articles\/(\w+)\/pinned$/, "變更置頂"],
  ["PUT", /^\/articles\/(\w+)\/slug$/, "變更文章網址"],
  ["POST", /^\/articles\/(\w+)\/archive$/, "封存文章"],
  ["DELETE", /^\/articles\/(\w+)$/, "刪除文章"],
  ["POST", /^\/articles\/(\w+)\/restore$/, "復原文章"],
  ["POST", /^\/articles\/(\w+)\/purge$/, "永久刪除文章"],
  ["POST", /^\/articles\/(\w+)\/snapshots\/\d+\/restore$/, "還原草稿快照"],
  ["POST", /^\/images$/, "上傳圖片"],
  ["PUT", /^\/taxa\/(\w+)\/[^/]+$/, "分類改名"],
  ["POST", /^\/taxa\/(\w+)\/[^/]+\/merge$/, "合併分類"],
  ["DELETE", /^\/taxa\/(\w+)\/[^/]+$/, "刪除分類"],
  ["PUT", /^\/profile$/, "儲存網站與關於"],
  ["POST", /^\/release-jobs$/, "更新網站"],
  ["POST", /^\/session$/, "登入"],
  ["DELETE", /^\/session$/, "登出"],
  ["DELETE", /^\/sessions$/, "登出所有裝置"],
];

/** The action in words, and what it was done to; a request this list does not know shows as it was sent. */
export function describe({ method, path }: Pick<AuditEntry, "method" | "path">, titles: Map<string, string>): { action: string; target: string } {
  const below = path.replace(/^\/api/, "");
  for (const [m, pattern, action] of ACTIONS) {
    const match = m === method && pattern.exec(below);
    if (!match) continue;
    const [, id] = match;
    if (!id) return { action, target: "" };
    const kind = TAXON[id];
    return { action, target: kind ? `${kind} ${below.split("/")[3]}` : (titles.get(id) ?? id) };
  }
  return { action: `${method} ${path}`, target: "" };
}

export function outcome(status: number): { text: string; ok: boolean } {
  if (status < 400) return { text: "成功", ok: true };
  const reason = status === 401 || status === 403 ? "被拒絕" : status === 409 ? "衝突，沒有寫入" : status >= 500 ? "CMS 發生錯誤" : "沒有完成";
  return { text: `${reason}（${status}）`, ok: false };
}
