# 參與開發

歡迎回報問題或提出修改。這是個人部落格的程式碼，大一點的功能請先開 issue 討論，再動手寫。

*Issues and pull requests are welcome in Chinese or English. For a larger feature, please open an issue first.*

## 開始之前

- 系統怎麼運作、為什麼這樣設計：[`docs/architecture/`](docs/architecture/)。已確認的設計決策在 [`docs/design/`](docs/design/)。
- 在本機執行與測試：[`README.md`](README.md) 的「git clone 之後怎麼用」。只改公開網站時不需要資料庫。
- 架自己的部落格不需要改程式，照 [`docs/fork-and-deploy.md`](docs/fork-and-deploy.md) 設定即可。

## 送出修改

1. 從最新的 `main` 開分支，例如 `fix/search-focus`，完成後對 `main` 開 pull request。
2. 改動小而聚焦，一個 PR 只做一件事。新功能與修正都要有測試，修正的測試在修改前要會失敗。
3. 送出前執行你改到的部分的測試：

   | 改到 | 指令 |
   | --- | --- |
   | `frontend/` | `npm test && npm run typecheck && npm run lint && npm run build`，版面或互動再跑 `npm run test:e2e` |
   | `cms/` | `npm test && npm run lint && npm run build`，版面或互動再跑 `npm run test:e2e`（需要 PostgreSQL） |
   | `backend/` | `uv run ruff check && uv run ruff format --check && uv run pytest -n auto`（需要 PostgreSQL，見 `README.md`） |

   CI 用 `npm run test:coverage` 跑前兩者的單元測試，另外檢查覆蓋率門檻；低於門檻時補上測試，不要調低門檻。

4. CI 全部通過才會合併。合併到 `main` 後，有改到 `frontend/`、`.nvmrc` 或 `deploy.yml` 時會自動部署網站。

## 規則

- 不要 commit 密碼、token 或 `.env`。
- 不要寫死個人的網域、帳號或名稱，改用 CMS 設定、環境變數或 repo variables，讓 fork 不用改程式。
- 新增相依套件要在 PR 說明理由。
- 改變架構或行為的決定，寫進 `docs/design/` 對應的 addendum。

## 待辦事項

[`docs/backlog.md`](docs/backlog.md) 只列還沒處理的問題。完成一項時，在同一個 PR 從清單刪除，並在 PR 說明寫上項目名稱；項目有編號時（例如 issue 清單裡的 `B82`），標題或說明也寫上編號。新發現的問題加在對應分類的最後。

## 安全問題

不要開公開 issue。請用 repo 的 **Security → Report a vulnerability** 私下回報；沒有這個按鈕時，開一個不含細節的 issue，請維護者提供聯絡方式。
