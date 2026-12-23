# CMS

Admin UI for the local CMS: article list with the Pending Deletion area, a split Markdown editor with live preview and Auto Save, and the 網站與關於 page form for the site name, description and About page (saved with an explicit 儲存 button). FastAPI serves the build at `/admin/` (see `backend/README.md`).

```sh
npm ci
npm test         # draft sync, taxon suggestions and the profile form
npm run build    # typecheck, then write dist/
npm run lint     # Biome's lint rules (../biome.jsonc) and knip: unused files, exports and dependencies
npm run test:e2e # browser tests on the built CMS and a throwaway backend (below)
npm run dev      # Vite dev server; proxies /api to 127.0.0.1:8000
```

`src/draft-sync.ts` owns the Auto Save and Publish protocol (ART-021): one request at a time, each carrying the revision the previous one returned. A 409 stops Auto Save until the author reloads.

`npm run test:e2e` signs in, creates, saves and publishes an article, and checks that a second tab's edit is not overwritten (409). `e2e/a11y.spec.ts` checks every page with axe (WCAG 2 A/AA) on phone and desktop, light and dark; add a new page to its `PAGES`. `e2e/serve.sh` starts the backend on port 8011 with a new database, `blog_e2e` on the local PostgreSQL by default. It **drops** that database first; set `E2E_DATABASE_URL` for another one, whose name must end in `_e2e`. The backend gets no GitHub credentials, so the tests cannot publish the site. The first run needs `npx playwright install chromium`.

## 文章語法

文章用 Markdown 撰寫，不能放原始 HTML（會顯示成文字）。除了一般語法，還可以用以下幾種，前三種的寫法與 GitHub 相同，預覽會照網站的樣子顯示。

**註腳**：在文字後面加 `[^名稱]`，再在任何地方寫一行 `[^名稱]: 註腳內容`。註腳依第一次出現的順序編號，顯示在文末的「註腳」區塊；視窗寬 1240px 以上時，網站改把它顯示在內文右側的引用處旁邊（預覽仍在文末）。內容要換行時，後面每一行縮排 4 個空格。

```markdown
GitHub Pages 只提供靜態檔案[^pages]。

[^pages]: 也不能設定回應標頭。
```

**提示框**：引言的第一行寫 `[!NOTE]`（注意）、`[!TIP]`（提示）、`[!IMPORTANT]`（重要）、`[!WARNING]`（警告）或 `[!CAUTION]`（小心），這一行不能有其他文字。其他寫法維持一般引言。

```markdown
> [!WARNING]
> 部署到子路徑時要設定 basePath。
```

**Mermaid 圖表**：語言寫 `mermaid` 的程式碼區塊會變成圖表，網站在建置時就畫好，讀者不需要下載 Mermaid。加一行 `%% title: 圖表說明` 當作螢幕閱讀器讀出的名稱。語法錯誤時預覽會顯示錯誤訊息，這時發布的網站更新會建置失敗，網站維持原樣，修正後再更新一次即可。

````markdown
```mermaid
%% title: 發布流程
flowchart LR
  A[CMS] --> B[內容 repo] --> C[GitHub Pages]
```
````

**寬圖**：適合架構圖。圖片單獨成一段、有說明文字，再把標題寫成 `wide`，在電腦上就可以比內文寬（最寬 940px，不超過原圖寬度）。預覽維持內文寬度。

```markdown
![系統架構](images/… "wide")
```

**GitHub 程式碼**：在 GitHub 的檔案頁選取幾行，按「Copy permalink」，把網址單獨貼成一段，網站就會顯示那幾行程式碼和來源連結。網址要含 commit（不能是分支），repo 要是公開的。網站更新時抓不到程式碼的話，那一段會顯示成一般連結。預覽只顯示連結和說明。

```markdown
https://github.com/使用者/repo/blob/<40 碼 commit>/src/app.py#L10-L20
```
