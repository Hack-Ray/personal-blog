# 變更紀錄 / Changelog

給 fork 看的重點與升級注意事項。每個 PR 的完整清單在 [Releases](https://github.com/Hack-Ray/personal-blog/releases)。版本號以 `backend/pyproject.toml` 為準，雲端 CMS 部署用的 `cms-v*` tag 是另一組編號。

Highlights and upgrade notes for forks. Every pull request is listed under [Releases](https://github.com/Hack-Ray/personal-blog/releases). Versions follow `backend/pyproject.toml`; the `cms-v*` tags that deploy a cloud CMS are numbered separately.

## 未發布 / Unreleased

### 升級注意 / Upgrade notes

- 沒有必填的新設定，也沒有新的 migration。照 [README](README.md) 的「跟上原 repo 的更新」更新即可。
  No new required settings and no new migrations. Update as described in "Keep your fork up to date" in the [README](README.md).
- 新的選用 Actions variable `FEEDBACK_REPO`：文章底部「到 GitHub 回報」連結與 `security.txt` 使用的 repo。fork 是公開的而且開啟 Issues 時，預設就是這個 fork；不想顯示時關閉 fork 的 Issues。
  New optional Actions variable `FEEDBACK_REPO`: the repository behind the report-a-mistake link and `security.txt`. It defaults to your fork when that is public and has Issues on; turn Issues off to hide the link.
- 雲端 CMS 的 log 預設改成一行一個 JSON 物件。有工具在讀原本的文字格式時，設 `LOG_FORMAT=text`。
  A cloud CMS now writes its log as one JSON object per line. Set `LOG_FORMAT=text` if something reads the old text format.
- 部署後會以 IndexNow 通知 Bing 等搜尋引擎哪些頁面變了。不想通知時，把 Actions variable `INDEXNOW` 設為 `off`。
  Each deploy tells Bing and other search engines through IndexNow which pages changed. Set the Actions variable `INDEXNOW` to `off` to stop that.
- `cms/src/` 依功能分成資料夾，公開網站的共用元件移到 `frontend/src/components/`，只給腳本用的模組移到 `frontend/src/tooling/`。改過這些檔案的 fork，同步時 git 多半會認出搬移；新位置見 [README](README.md) 的「目錄結構」。
  `cms/src/` is split into folders by feature, the site's shared components moved to `frontend/src/components/`, and modules only the scripts use moved to `frontend/src/tooling/`. If your fork changed these files, git follows most of the moves when you sync; see "Directory layout" in the [README](README.md) for the new places.
- 網站的外觀改變很多。同步前可以先在本機建置，確認你的內容看起來正常。
  The site looks quite different. Build it locally with your content before you sync, to check how it looks.

### 公開網站 / Public site

- 新的首頁、文章卡片、頁首、頁尾與歸檔時間軸；新的字級、間距與強調色；主題選單可選淺色、深色或跟隨系統，並支援高對比模式。
  New home page, article cards, header, footer and archive timeline; new type scale, spacing and accent colour; a light, dark or system theme menu and high-contrast support.
- 深色主題改成分層的深灰，按鈕與圖示統一；樣式拆到 `src/app/styles/`，顏色在 `tokens.css`。改過 `globals.css` 的 fork 同步時會有衝突，請把修改搬到對應的檔案。`npm run dev` 的 `/styleguide/` 可以看所有主要元件。
  Layered dark greys, one set of buttons and icons; the styles are split into `src/app/styles/`, with the colours in `tokens.css`. If your fork changed `globals.css`, the sync will conflict: move your changes to the matching file. `/styleguide/` under `npm run dev` shows the main components.
- 系列總覽與系列頁、麵包屑、相關文章卡片、系列進度。
  Series index and pages, breadcrumbs, related article cards and series progress.
- 程式碼區塊支援檔名、行號、標示行與 diff，長的會收合；圖表可以放大；列印樣式。
  Code blocks with file names, line numbers, marked lines and diffs, folded when long; zoomable diagrams; print styles.
- 搜尋頁可以按主題篩選，搜尋框列出最近的搜尋；手機導覽列往下捲時收起；一週內的文章顯示「3 天前」；空的列表有說明；GitHub 釘選專案卡片多了語言比例與更新日期。
  A topic filter and recent searches; the phone nav slides away while scrolling down; articles of the last week read "3 天前"; empty lists explain themselves; pinned GitHub repositories show their languages and last push.
- 寬螢幕上註腳顯示在內文旁；選取文字可以複製那一段的連結；標題寫 `wide` 的圖片可以比內文寬。
  Footnotes beside the text on wide screens; links to a selected passage; images titled `wide` may be wider than the text.
- 超過 2 年沒有更新的文章會提醒內容可能過時。
  Articles not updated for 2 years say that they may be out of date.
- 換頁時淡入，文章卡片的圖片會移到文章封面；系統設定減少動態效果時直接換頁。
  Pages fade in, and an article's image moves from its card to the cover; readers who prefer reduced motion see neither.
- 專案可以在 CMS 設定封面圖，整張卡片都能點；展開的標籤可以再收合。
  A project can have a cover image, set in the CMS; the whole card is a link, and opened tags fold again.
- 圖片輸出多種寬度與 AVIF；RSS 有全文；`llms.txt`、`security.txt`。
  Images in several widths and AVIF; full-text RSS; `llms.txt` and `security.txt`.
- 每個主題的 RSS、JSON Feed（`/feed.json`）、年度回顧頁（`/archive/<年>/`）；文章可以直接顯示 GitHub 上的程式碼；關於頁可以寫「最近在做的事」。
  RSS for each topic, a JSON Feed (`/feed.json`) and a review page for each year (`/archive/<year>/`); articles can show code from GitHub; the About page can say what you are doing now.
- 發布文章時的網站建置變快：字型、npm 套件與處理過的圖片會沿用上一次的，只處理新的圖片。搜尋結果一次顯示 50 筆。
  Publishing builds the site faster: the font, the npm packages and the processed images are kept between builds, so only new images are processed. Search shows 50 results at a time.

### CMS

- 文章列表上方顯示上次備份、上次更新網站與 GitHub 憑證；「操作紀錄」頁列出最近的修改與登入；「寫作回顧」頁以月或季整理發文與流量。
  The article list shows the last backup, the last website update and the GitHub credential; an audit page lists recent changes and sign-ins; a writing review sums up posts and traffic by month or quarter.
- 匯出的 Snapshot 會先依 JSON Schema 檢查，不合格式就不寫入內容 repo。
  Every exported Snapshot is checked against a JSON Schema before it is written to the content repository.
- 發布前檢查：站內連結、圖片替代文字、摘要、標題階層；可以比較快照的差異。
  Checks before publishing (site links, alt text, excerpt, headings) and a snapshot diff.
- 字數、Ctrl+S、格式按鈕、文章篩選與未發布變更的提示；還原快照可以復原。
  Word count, Ctrl+S, format buttons, article filters and an unpublished-changes notice; restoring a snapshot can be undone.
- 文章範本、複製文章、手機寬度預覽；登入到期前與太久沒發布新文章時會提醒。
  Article templates, article copies and a phone-width preview; reminders before the sign-in expires and after a long gap between new articles.
- 內文與預覽一起捲動；手機上儲存狀態、預覽切換與發布固定在畫面底部，內文與預覽一次顯示一個。
  The Markdown and the preview scroll together; on a phone the save status, a preview switch and publishing stay at the bottom, with one pane shown at a time.
- CMS 的顏色、字體、間距與深色模式和公開網站一致。改了網站的設計變數時，`cms/src/tokens.css` 要一起改。
  The CMS shares the site's colours, fonts, spacing and dark mode. If you change the site's design tokens, change `cms/src/tokens.css` too.
- 修正：只放在註腳裡的圖片會被當成沒有使用，7 天後刪除。已經被刪除的圖片要重新上傳。同步後先更新 CMS 再發布，否則網站建置會指出缺少的註腳圖片。
  Fixed: an image used only in a footnote counted as unused and was deleted after 7 days. Upload images already lost that way again. After you sync, update the CMS before you publish, or the site build reports such images as missing.

### 安全 / Security

- 修正：`<code>`、`<kbd>`、`<pre>` 之間寫壞的 HTML 標籤會原樣輸出到網站、RSS 與 CMS 預覽。CSP 會擋下其中的程式，但擋不住 `<meta>` 把讀者或作者轉到別的網站。請同步後重新部署網站，並更新 CMS。
  Fixed: a malformed HTML tag between `<code>`, `<kbd>` or `<pre>` reached the site, the RSS feed and the CMS preview as HTML. The CSP stopped its scripts, but not a `<meta>` that sends the reader or author to another site. Deploy the site and update the CMS after you sync.
- CMS 限制請求的大小；沒有登入的人不能再用很大的登入請求耗盡主機記憶體。上傳的圖片只交給 PNG、JPEG、GIF 與 WebP 的解碼器。
  The CMS limits the size of a request, so nobody can use up the host's memory with a huge sign-in request. Uploaded images only reach the PNG, JPEG, GIF and WebP decoders.
- 雲端主機的 `cloudflared` 預設版本更新了，但容器不會自己更新，步驟見 [`docs/cloud-ec2.md`](docs/cloud-ec2.md) 第 9 節。
  The default `cloudflared` for a cloud host is newer, but the containers do not update themselves; see section 9 of [`docs/cloud-ec2.md`](docs/cloud-ec2.md).

### 維運 / Operations

- 部署失敗、網站太大與外部連結失效時自動開 issue；PR 會附上畫面前後對照，並留言比較頁面大小與 Lighthouse 分數。
  Issues open by themselves for a failed deploy, a site near the size limit and dead external links; pull requests get before-and-after screenshots and a comment that compares page weight and Lighthouse scores.
- `backend/compose.dev.yaml` 一個指令啟動試用的 CMS；`check-fork.mjs` 檢查 fork 的 GitHub 設定。
  `backend/compose.dev.yaml` starts a CMS to try out with one command; `check-fork.mjs` checks a fork's GitHub settings.
- 架構圖有英文版（`docs/architecture/diagrams.en.md`）；待決的設計問題改用 GitHub issue 追蹤（label `question`）。
  The architecture diagrams have English versions (`docs/architecture/diagrams.en.md`); open design questions are GitHub issues labelled `question`.
- `frontend/stryker.config.json` 可以跑 mutation testing，檢查核心模組的測試抓不抓得到錯（[`frontend/README.md`](frontend/README.md)）。
  `frontend/stryker.config.json` runs mutation testing, which checks that the tests of the core modules notice mistakes ([`frontend/README.md`](frontend/README.md)).
- CodeQL、OpenSSF Scorecard、CMS image 的漏洞掃描與套件清單。
  CodeQL, OpenSSF Scorecard, and a vulnerability scan and package list for the CMS image.

## 已發布 / Released

- [v1.0.0](https://github.com/Hack-Ray/personal-blog/releases/tag/v1.0.0)（2026-11-01）：第一個正式版。**有破壞性變更**：發布只走 GitHub API，`git pull` 之前要先改 `backend/.env`。 / First stable release. **Breaking**: publishing goes only through the GitHub API; change `backend/.env` before you pull.
- [v0.3.0](https://github.com/Hack-Ray/personal-blog/releases/tag/v0.3.0)（2026-10-28）：註腳、提示框、Mermaid、分享圖、定時備份、流量數據。 / Footnotes, callouts, Mermaid, share images, scheduled backups, traffic page.
- [v0.2.0](https://github.com/Hack-Ray/personal-blog/releases/tag/v0.2.0)（2026-10-26）：CMS 預設在背景執行，準備雲端與自訂網域。 / The CMS runs in the background; groundwork for the cloud and custom domains.
- [v0.1.0](https://github.com/Hack-Ray/personal-blog/releases/tag/v0.1.0)（2026-10-22）：第一版。 / First version.
