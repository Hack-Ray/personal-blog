# 待辦事項

這份清單只記錄還沒處理的問題。完成一項就從清單刪除，在 commit 或 PR 說明寫上項目編號；處理紀錄留在 git 歷史與 PR。已確認的設計決策寫進 `docs/design/` 的 addendum，不留在這裡。新發現的問題加在對應分類的最後。


## 之後再做

- [ ] **合併標籤後，舊的標籤網址會變成 404。** 在「主題與標籤」頁合併 topic、tag 或系列時，`taxa.merge` 刪除來源 slug，`/tags/<舊 slug>/`（topic 為 `/topics/<舊 slug>/`，系列為 `/series/<舊 slug>/`）就不再產生。文章 slug 有轉址頁，分類網址沒有。改名只改名稱，網址不變，不受影響。
  - 做法：合併時記下「舊 slug → 新 slug」，匯出到 Snapshot，前端為舊網址產生和文章相同的轉址頁（`noindex` 加 canonical 指向新網址），並從 sitemap 排除。這會改 Snapshot 格式與資料表，要寫進 addendum。
  - 在那之前：需要時用 `frontend/scripts/retired-taxa.ts` 產生清單，匯入 CDN 做 301（[`site-domain.md`](site-domain.md)）。
  - 何時做：等舊標籤網址有外部連結或搜尋流量時再做（CMS「流量數據」頁的熱門頁面看得到）。編輯器的 Topic、Tags、系列欄位也會提示現有的項目，從源頭減少需要合併的重複標籤。
