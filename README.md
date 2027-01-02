# Personal Blog

[![Deploy site](https://github.com/Hack-Ray/personal-blog/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/Hack-Ray/personal-blog/actions/workflows/deploy.yml)
[![CodeQL](https://github.com/Hack-Ray/personal-blog/actions/workflows/codeql.yml/badge.svg?branch=main)](https://github.com/Hack-Ray/personal-blog/actions/workflows/codeql.yml)
[![Release](https://img.shields.io/github/v/release/Hack-Ray/personal-blog)](https://github.com/Hack-Ray/personal-blog/releases)
[![License](https://img.shields.io/github/license/Hack-Ray/personal-blog)](LICENSE)

[繁體中文](#繁體中文) · [English](#english)

自架的部落格系統：在自己的 CMS 寫作，公開網站是部署在 GitHub Pages 的靜態網站。CMS 預設跑在自己的電腦上，也可以放到雲端主機：AWS EC2 與 Cloudflare（[`docs/cloud-ec2.md`](docs/cloud-ec2.md)）或 Tailscale（[`docs/cloud-tailscale.md`](docs/cloud-tailscale.md)）。作者的 CMS 在自己的 Mac 上，經 Cloudflare Tunnel 從外面連線（[`docs/local-setup.md`](docs/local-setup.md) 第 17 節）。Fork 之後不需要改程式，照 [`docs/fork-and-deploy.md`](docs/fork-and-deploy.md) 設定就能架出自己的部落格。

A self-hosted blog: you write in your own CMS, and the public site is a static site on GitHub Pages. The CMS runs on your computer by default and can move to a cloud host; the author's runs on a Mac, reached through Cloudflare Tunnel and Access. A fork needs no code changes; [`docs/fork-and-deploy.md`](docs/fork-and-deploy.md) (in Traditional Chinese) walks from the fork to the first published article.

範例 / Example: <https://hackray.dev/>

| 公開網站 / Public site | CMS 編輯器 / CMS editor |
| --- | --- |
| <picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/site-dark.webp"><img src="docs/images/site-light.webp" alt="公開網站首頁：網站名稱與簡介、看文章按鈕、最新文章 / The public site's home page with its introduction and latest articles"></picture> | <img src="docs/images/cms.webp" alt="CMS 編輯器：左邊寫 Markdown，右邊即時預覽 / The CMS editor with Markdown on the left and a live preview on the right"> |

截圖是範例內容 / Screenshots show the sample content. 架構 / Architecture: [圖](#架構) · [diagram](#architecture) · [系統怎麼運作](docs/architecture/how-it-works.md) · [為什麼這樣設計](docs/architecture/why.md)（in Traditional Chinese）

---

## 繁體中文

[架構](#架構) · [目錄結構](#目錄結構) · [發布流程](#發布流程) · [優勢](#優勢) · [怎麼用](#git-clone-之後怎麼用)

### 架構

```text
你的電腦或雲端主機                         GitHub
┌─────────────────────────────┐          ┌──────────────────────────────────┐
│ CMS 介面 (cms/)              │          │ 內容 repo（private）             │
│   ↓ /api                    │  API     │   manifest.json、profile.json、   │
│ 後端 (backend/) ── PostgreSQL│ ───────→ │   articles/、images/              │
│   「更新網站」匯出 Snapshot   │          └───────────────┬──────────────────┘
└──────────────┬──────────────┘                          │ checkout
               │ 啟動 Deploy site workflow                ↓
               └────────────────────────→ GitHub Actions：CI → 建置 frontend/ → GitHub Pages
```

### 目錄結構

```text
backend/               CMS API：Python 3.12+、FastAPI、PostgreSQL 16、SQLAlchemy、Alembic、uv
  blog/                程式，一個檔案負責一件事（articles、images、release…）；api.py 是所有路由
  migrations/          資料表的變更
  scripts/             啟動、備份、還原與雲端部署
  tests/
cms/                   CMS 介面，由後端在 /admin/ 提供：Vite、React、TypeScript
  src/                 第一層是各畫面共用的檔案：進入點、API、登入、樣式
    articles/          文章列表、篩選、範本
    editor/            編輯器、自動儲存、發布前檢查、快照
    markdown/          預覽與文章語法
    releases/          「網站發布」頁、部署與系統狀態
    pages/             其他頁面：分類、圖片、網站與關於、流量數據、寫作回顧、操作紀錄
  e2e/                 瀏覽器測試
frontend/              公開網站：Next.js（output: "export"）、TypeScript、marked、shiki
  src/app/             每個網址一個資料夾；styles/ 是全站樣式
  src/components/      版面與多個頁面共用的元件
  src/content/         讀取 Snapshot，轉成頁面、搜尋索引、RSS 與 sitemap
  src/tooling/         只給 scripts/ 用的模組：CSP、IndexNow、圖片快取、外部連結檢查
  scripts/             建置的各個步驟與檢查
  sample-site-data/    範例內容，本機建置與 CI 使用
  test-fixtures/       三個子專案共用的測試資料
  e2e/                 瀏覽器測試
infra/aws/             雲端 CMS 的 CloudFormation template
docs/                  文件，見下表
.github/               CI、部署與定期檢查；actions/ 是 workflow 共用的步驟
Dockerfile             雲端 CMS 的 image（後端加上建置好的 CMS 介面）
biome.jsonc            cms/ 與 frontend/ 共用的 lint 規則
AGENTS.md、.claude/    AI agent 的專案說明與工作流程
```

新功能該放哪裡，見 [`how-it-works.md` 第 4 節](docs/architecture/how-it-works.md#4-程式碼位置)。

| 想做的事 | 文件 |
| --- | --- |
| 架自己的部落格 | [`fork-and-deploy.md`](docs/fork-and-deploy.md)、[`site-domain.md`](docs/site-domain.md)（網域與 CDN）、[`portable-cms.md`](docs/portable-cms.md)（API 發布與 GitHub App） |
| 在本機安裝、備份與還原 | [`local-setup.md`](docs/local-setup.md) |
| 把 CMS 放到雲端 | [`cloud-ec2.md`](docs/cloud-ec2.md) 或 [`cloud-tailscale.md`](docs/cloud-tailscale.md)，共用的參考是 [`cms-deployment.md`](docs/cms-deployment.md) |
| 看流量數據 | [`analytics.md`](docs/analytics.md) |
| 了解架構 | [`docs/architecture/`](docs/architecture/README.md)（怎麼運作、為什麼）、[`docs/design/`](docs/design/)（決策紀錄） |
| 看待辦事項與作者的環境 | [`backlog.md`](docs/backlog.md)、[`maintainer-notes.md`](docs/maintainer-notes.md) |

| GitHub Actions（`.github/workflows/`） | 用途 |
| --- | --- |
| `ci.yml`、`lint.yml` | 三組測試、lint 規則與沒用到的程式碼 |
| `visual-diff.yml` | 列出 PR 改到外觀的頁面，比較頁面大小與 Lighthouse 分數 |
| `deploy.yml`、`deploy-alert.yml` | 部署網站；部署失敗或網站快到大小上限時開 issue |
| `cms-image.yml`、`dev-compose.yml`、`cms-deploy.yml`、`sbom.yml` | 檢查 CMS 容器與本機試用環境、部署雲端 CMS（預設停用）、在 release 附上套件清單 |
| `codeql.yml`、`scorecard.yml` | 掃描程式碼與 repo 設定的安全問題 |
| `token-expiry.yml`、`external-links.yml` | 每週檢查 token 期限與外部連結，有問題就開 issue |

每個 workflow 的觸發條件與細節在 [`how-it-works.md` 第 3.7 節](docs/architecture/how-it-works.md#37-ci-與部署-workflow)。

### 發布流程

網站內容不在這個 repo，而在你自己建立的 private 內容 repo。

1. 在 CMS 按「發布」：在資料庫建立一個新的 Published Version。這一步不會改變網站。
2. 在「網站發布」頁按「更新網站」：後端把所有已發布文章、網站名稱與簡介、關於頁匯出成 Snapshot（`manifest.json`、`profile.json`、`articles/`、`images/`），透過 GitHub API commit 到內容 repo，再啟動 `Deploy site` workflow。
3. `.github/workflows/deploy.yml` 先跑 CI，再以這份 Snapshot 建置 `frontend/`，部署到 GitHub Pages。CMS 會追蹤這次部署，顯示成功或失敗。

後端與前端之間只透過 Snapshot 溝通，格式以 `frontend/src/content/parse.ts` 為準；後端測試會用它驗證匯出結果。

### 優勢

- **讀者端快又安全。** 公開網站是預先產生的 HTML，沒有伺服器與資料庫可以被攻擊，也不需要主機費用。每頁都帶 CSP，只執行網站自己的 script 與 giscus。
- **CMS 不對外開放。** 後端只綁定 `127.0.0.1`。放到雲端時，主機不開進站連接埠，只經 Cloudflare Access 或 Tailscale 連到。密碼登入時以 scrypt 雜湊保存密碼，Session cookie 為 `HttpOnly`、`SameSite=Strict`，閒置 1 天或登入滿 3 天就要重新登入，也可以從介面登出所有裝置。同一個來源連續 5 次密碼錯誤後要等待，之後每錯一次等待時間加倍（最長 15 分鐘），其他來源不受影響。CMS 拒絕跨來源寫入與白名單以外的 Host，回應帶 CSP 等安全標頭。
- **不怕寫壞或誤刪。** 草稿自動儲存並保留快照，可以還原；發布會產生新版本而不覆蓋舊版本；刪除的文章保留 30 天可以復原。資料庫在 CMS 啟動時備份一次，開著的期間每 24 小時再備份一次；還原前會先備份目前的資料，還原後下一次「更新網站」會讓網站回到備份當時的內容。
- **壞掉的內容不會上線。** 建置時會檢查 Snapshot 是否完整（版本一致、圖片都在），任何一項不符就停止部署；CI 沒過也不部署。較舊的程式碼建置不會蓋掉較新的部署。
- **網址穩定。** 文章網址預設是不會改變的 ULID（`/posts/<docId>/`），也可以在 CMS 設定英文 slug（`/posts/<slug>/`）。上線過的舊網址會留下轉址頁，giscus 留言一律綁 ULID，改標題或 slug 都不會讓連結或留言失效。
- **讀者功能齊全。** 程式碼高亮（淺色與深色）、目錄、上一篇與下一篇、系列與相關文章、主題與標籤頁、歸檔與年度回顧、站內搜尋（顯示內文片段並標出搜尋字詞）、RSS（全站與各主題）與 JSON Feed、深淺色切換、Open Graph 預覽圖（沒有封面的文章自動用標題產生）、分享按鈕（Facebook、X、Threads、LINE，不載入任何平台的程式）、GitHub 釘選專案與 giscus 留言。
- **文章語法。** Markdown 之外支援註腳（`[^1]`，寬螢幕上顯示在內文旁）、提示區塊（`> [!NOTE]`）、超出內文寬度的寬圖（`![說明](圖片 "wide")`）與 Mermaid 圖表。圖表在建置時轉成 SVG，讀者端不載入 Mermaid；CMS 預覽也看得到圖表。
- **不追蹤讀者也看得到流量。** 公開網站沒有分析或追蹤程式。網站接上 Cloudflare 與 Google Search Console 後，CMS 的「流量數據」頁可以從它們的 API 讀取每日流量與搜尋字詞（選用，見 [`docs/analytics.md`](docs/analytics.md)）。
- **圖片自動處理。** 上傳的圖片依內容判斷格式，縮到最寬 1440px 並轉成 WebP，同時移除 EXIF（例如照片的 GPS 位置）。沒被引用超過 7 天的圖片會自動清除。
- **內容與程式分開。** 內容在獨立的 private repo，有完整的 git 歷史；程式碼可以公開，也可以換掉整個前端而不動內容。

### git clone 之後怎麼用

需要的工具：Docker、[uv](https://docs.astral.sh/uv/)、Node.js 22、Git。完整步驟（含 Windows 說明、備份與還原、搬到新電腦）在 [`docs/local-setup.md`](docs/local-setup.md)。

#### 1. 只看公開網站（不需要資料庫）

```sh
git clone https://github.com/<你的帳號>/personal-blog.git   # 你的 fork
cd personal-blog/frontend
npm ci
npx playwright install chromium                     # 只需一次；建置時用它把 Mermaid 圖表轉成 SVG
BASE_PATH= npm run build      # 用 sample-site-data/ 的範例內容建置到 out/，網址從根路徑開始
python3 -m http.server --directory out 3000         # 打開 http://localhost:3000/
```

不設 `BASE_PATH` 時，網站建置在 `/personal-blog/` 底下（部署時改用你的 Pages 網址）。要用自己的內容建置，設定 `SITE_DATA_DIR=/path/to/content`。

#### 2. 在本機跑 CMS 寫文章

```sh
cd personal-blog/backend
docker compose up -d --wait                          # PostgreSQL 16，只開放 127.0.0.1:5432
cp .env.example .env                                 # 之後填 CONTENT_REPO、DEPLOY_REPO 與 CMS_GITHUB_TOKEN
uv sync
uv run --env-file .env alembic upgrade head          # 建立資料表
uv run --env-file .env python -m blog.auth           # 設定管理員密碼（至少 12 字元）
(cd ../cms && npm ci && npm run build)
uv run --env-file .env uvicorn blog.api:app --host 127.0.0.1 --port 8000
```

打開 <http://127.0.0.1:8000/admin/> 登入。請保持 `--host 127.0.0.1`，不要改成 `0.0.0.0`。之後平常用 `scripts/start.sh` 啟動，它會先備份、執行 migration 與到期的清理（見 [`docs/local-setup.md`](docs/local-setup.md) 第 9 節）。

要使用「更新網站」，還需要你的內容 repo（`CONTENT_REPO`）、你的 fork（`DEPLOY_REPO`）與 GitHub token（`CMS_GITHUB_TOKEN`），設定方式見 [`docs/fork-and-deploy.md`](docs/fork-and-deploy.md)。

#### 3. 改成你自己的部落格

Fork 後不需要改程式，只要設定以下項目（從 Fork 到發布第一篇文章的完整步驟見 [`docs/fork-and-deploy.md`](docs/fork-and-deploy.md)）：

| 位置 | 要設定的內容 |
| --- | --- |
| 你的 GitHub 帳號 | 建立 private 內容 repo，預設名稱是 `<fork 名稱>-content`，例如 `you/personal-blog-content` |
| repo 的 Settings → Pages | Source 選 GitHub Actions。網站網址與 basePath 由 Pages 決定，自訂網域也一樣（見 [`docs/site-domain.md`](docs/site-domain.md)） |
| repo 的 Actions secret `CONTENT_REPO_TOKEN` | 可以讀取你的內容 repo 的 token |
| repo 的 Actions variable `CONTENT_REPO`（選用） | 內容 repo 不叫 `<fork 名稱>-content` 時才需要 |
| repo 的 Actions variables `GISCUS_REPO_ID`、`GISCUS_CATEGORY_ID`（選用） | 從 <https://giscus.app> 取得；沒設定就不顯示留言 |
| repo 的 Actions variable `PINNED_GITHUB_USER`（選用） | 你的 GitHub 帳號名稱；文章頁以外的每一頁會顯示它的釘選專案 |
| repo 的 Actions variable `FEEDBACK_REPO`（選用） | 文章底部「到 GitHub 回報」連結開 issue 的 repo；預設是這個 fork，但要是公開的而且開啟了 Issues |
| `backend/.env` 的 `DEPLOY_REPO` | 你的 fork，例如 `you/personal-blog` |

預設做法是 CMS 跑在本機，網站部署到 GitHub Pages。API 發布與 GitHub App 認證見 [`docs/portable-cms.md`](docs/portable-cms.md)。把 CMS 放到雲端見 [`docs/cloud-ec2.md`](docs/cloud-ec2.md)（EC2 與 Cloudflare）或 [`docs/cloud-tailscale.md`](docs/cloud-tailscale.md)，兩者共用的部署參考是 [`docs/cms-deployment.md`](docs/cms-deployment.md)。

網站名稱、簡介、關於頁與頁尾在 CMS 的「網站與關於」頁編輯，第一次發布前請換掉預設的 `Your Name`。網站圖示與預設分享圖由 `frontend/public/icon.svg` 產生：換掉這個檔案，在 `frontend/` 執行 `npm run icons`，再 commit 產生的圖檔。

#### 4. 開發與測試

CI（`.github/workflows/ci.yml`）在每個 pull request 與每次 push 到 `main`（由 `deploy.yml` 呼叫）執行以下三組測試：

```sh
# backend：需要 PostgreSQL 與 Node 22（契約測試會執行前端的 Snapshot parser）
cd backend && uv run ruff check && uv run ruff format --check && TEST_DATABASE_URL=postgresql+psycopg://blog:blog@127.0.0.1:5432/blog_test uv run pytest -n auto

# cms
cd cms && npm ci && npm test && npm run build
npx playwright install chromium && npm run test:e2e   # 瀏覽器測試；需要 PostgreSQL 與 uv，會重建資料庫 blog_e2e

# frontend：以 frontend/sample-site-data 的範例內容建置
cd frontend && npm ci && npm test && npm run typecheck && npm run build
```

frontend 建置後，CI 還會檢查連結、頁面與圖片大小、無障礙（axe）與瀏覽器測試；跟效能有關的變更另外跑 Lighthouse。門檻在 `frontend/quality-budget.json`，本機執行方式見 [`frontend/README.md`](frontend/README.md)。

開發 CMS 介面時，可以在 `cms/` 執行 `npm run dev`，Vite 會把 `/api` 轉給 `127.0.0.1:8000` 的後端。

合併到你的 fork 的 `main` 時，有改到 `frontend/`、`.nvmrc` 或 `deploy.yml` 才會重新部署網站，其他修改只跑 CI。送出修改的規則見 [`CONTRIBUTING.md`](CONTRIBUTING.md)。各部分的細節：[`backend/README.md`](backend/README.md)、[`frontend/README.md`](frontend/README.md)、[`cms/README.md`](cms/README.md)。

#### 5. 跟上原 repo 的更新

Fork 不會自動更新，要由你把原 repo 的新版本拉進來。原 repo 發布新版本時，`scripts/start.sh` 啟動時會顯示一行提醒（見下方）。

1. 在你的 fork 頁面按 **Sync fork** → **Update branch**。也可以用指令：

   ```sh
   gh repo sync <你的帳號>/personal-blog -b main
   ```

   或用 git，第一次先加上原 repo：

   ```sh
   git remote add upstream https://github.com/Hack-Ray/personal-blog.git
   git fetch upstream
   git checkout main
   git merge upstream/main
   git push origin main
   ```

2. 在本機拉下更新，更新套件後重新啟動（[`docs/local-setup.md`](docs/local-setup.md) 第 9 節）：

   ```sh
   git pull
   cd backend && uv sync && (cd ../cms && npm ci && npm run build) && scripts/start.sh
   ```

   `start.sh` 會先備份再執行新的 migration，所以 migration 出問題時可以還原。

建議：

- 讓 fork 的 `main` 和原 repo 一致，你自己的修改放在別的分支，同步後再 `git rebase main`。這樣同步時很少衝突。按 Sync fork 遇到衝突時，GitHub 會請你在本機處理。
- 同步到 fork 的 `main` 也算一次 push：有改到 `frontend/`、`.nvmrc` 或 `deploy.yml` 時會重新部署你的網站。
- 更新前先看 [`CHANGELOG.md`](CHANGELOG.md) 的升級注意，確認有沒有要改的設定。也可以在原 repo 按 **Watch → Custom → Releases**，有新版本時收到通知。

`start.sh` 的提醒只顯示訊息，不會改動程式碼。它向 GitHub 查詢 `Hack-Ray/personal-blog` 的最新 release，比 `backend/pyproject.toml` 的版本新時才顯示；離線或查詢失敗時不顯示，最多等 3 秒。要查詢別的 repo，在 `backend/.env` 設定 `UPDATE_CHECK_REPO=<owner>/<repo>`；設成 `off` 則停用。

---

## English

[Architecture](#architecture) · [Directory layout](#directory-layout) · [Publishing](#publishing) · [Advantages](#advantages) · [Using the project](#using-the-project-after-git-clone)

### Architecture

More diagrams, in English: [the release flow, release states and the cloud CMS](docs/architecture/diagrams.en.md).

```text
Your computer or a cloud host              GitHub
┌─────────────────────────────┐          ┌──────────────────────────────────┐
│ CMS UI (cms/)                │          │ content repo (private)           │
│   ↓ /api                    │  API     │   manifest.json, profile.json,   │
│ Backend (backend/) ─ Postgres│ ───────→ │   articles/, images/             │
│   "Update site" exports      │          └───────────────┬──────────────────┘
│   a Snapshot                 │                          │ checkout
└──────────────┬──────────────┘                          ↓
               │ starts the Deploy site workflow
               └────────────────────────→ GitHub Actions: CI → build frontend/ → GitHub Pages
```

### Directory layout

```text
backend/               CMS API: Python 3.12+, FastAPI, PostgreSQL 16, SQLAlchemy, Alembic, uv
  blog/                The code, one file per concern (articles, images, release…); api.py has every route
  migrations/          Database schema changes
  scripts/             Start, back up, restore and deploy to the cloud
  tests/
cms/                   CMS UI, served by the backend at /admin/: Vite, React, TypeScript
  src/                 Top level: what every screen shares (entry point, API, sign-in, styles)
    articles/          Article list, filters, templates
    editor/            Editor, autosave, checks before publishing, snapshots
    markdown/          Preview and article syntax
    releases/          The "網站發布" (Releases) page, deploy and system status
    pages/             The other pages: taxonomy, images, site and About, traffic, writing review, audit log
  e2e/                 Browser tests
frontend/              Public site: Next.js (output: "export"), TypeScript, marked, shiki
  src/app/             One folder per URL; styles/ holds the site's styles
  src/components/      The layout's components and those that several pages share
  src/content/         Reads the Snapshot and turns it into pages, the search index, RSS and the sitemap
  src/tooling/         Modules only scripts/ uses: CSP, IndexNow, the image cache, the external link check
  scripts/             Build steps and checks
  sample-site-data/    Sample content for local builds and CI
  test-fixtures/       Test data the three subprojects share
  e2e/                 Browser tests
infra/aws/             CloudFormation template for the cloud CMS
docs/                  Documentation, listed below
.github/               CI, deploys and scheduled checks; actions/ holds the steps that workflows share
Dockerfile             Image for the cloud CMS (the backend plus the built CMS UI)
biome.jsonc            Lint rules that cms/ and frontend/ share
AGENTS.md, .claude/    Project notes and workflows for AI agents
```

For where a new feature goes, see [`how-it-works.md` section 4](docs/architecture/how-it-works.md#4-程式碼位置).

The documents are in Traditional Chinese, except the [architecture diagrams](docs/architecture/diagrams.en.md).

| To | Read |
| --- | --- |
| Set up your own blog | [`fork-and-deploy.md`](docs/fork-and-deploy.md), [`site-domain.md`](docs/site-domain.md) (domain and CDN), [`portable-cms.md`](docs/portable-cms.md) (API publishing and GitHub App) |
| Install locally, back up and restore | [`local-setup.md`](docs/local-setup.md) |
| Run the CMS on a cloud host | [`cloud-ec2.md`](docs/cloud-ec2.md) or [`cloud-tailscale.md`](docs/cloud-tailscale.md); [`cms-deployment.md`](docs/cms-deployment.md) covers what both share |
| See traffic data | [`analytics.md`](docs/analytics.md) |
| Understand the architecture | [`docs/architecture/`](docs/architecture/README.md) (how and why), [`docs/design/`](docs/design/) (decision record) |
| See open work and the author's setup | [`backlog.md`](docs/backlog.md), [`maintainer-notes.md`](docs/maintainer-notes.md) |

| GitHub Actions (`.github/workflows/`) | Purpose |
| --- | --- |
| `ci.yml`, `lint.yml` | The three test suites, lint rules and unused code |
| `visual-diff.yml` | Lists the pages whose look a pull request changes, and compares page weight and Lighthouse scores |
| `deploy.yml`, `deploy-alert.yml` | Deploy the site; open an issue when a deploy fails or the site nears the size limit |
| `cms-image.yml`, `dev-compose.yml`, `cms-deploy.yml`, `sbom.yml` | Check the CMS container and the local trial setup, deploy a cloud CMS (off by default), attach the package list to a release |
| `codeql.yml`, `scorecard.yml` | Scan the code and the repo settings for security problems |
| `token-expiry.yml`, `external-links.yml` | Check the token's expiry and external links every week, and open an issue when something is wrong |

The triggers and details of each workflow are in [`how-it-works.md` section 3.7](docs/architecture/how-it-works.md#37-ci-與部署-workflow).

### Publishing

The site's content does not live in this repo. It lives in a private content repo you create.

1. Press "發布" (Publish) in the CMS. This creates a new Published Version in the database and does not change the site.
2. Press "更新網站" (Update site) on the "網站發布" (Releases) page. The backend exports every published article, the site name and description, and the About page as a Snapshot (`manifest.json`, `profile.json`, `articles/`, `images/`), commits it to the content repo through the GitHub API, and starts the `Deploy site` workflow.
3. `.github/workflows/deploy.yml` runs CI, builds `frontend/` from that Snapshot, and deploys it to GitHub Pages. The CMS follows the run and shows whether it succeeded.

The backend and the frontend talk only through the Snapshot. `frontend/src/content/parse.ts` defines its format, and the backend tests run that parser on their exports.

### Advantages

- **Fast and safe for readers.** The public site is prebuilt HTML. There is no server or database to attack and no hosting bill. Every page carries a CSP that runs only the site's own scripts and giscus.
- **The CMS is not exposed.** The backend binds only to `127.0.0.1`. On a cloud host no inbound port is open, and the CMS is reached only through Cloudflare Access or Tailscale. With password sign-in it stores the password as a scrypt hash. The session cookie is `HttpOnly` and `SameSite=Strict`; a session ends after a day idle or three days in total, and the CMS can sign out every device. After five wrong passwords, that client address must wait, and each further failure doubles the wait (up to 15 minutes) without locking out other addresses. Cross-origin writes and Host headers outside the allow list are refused, and responses carry a CSP and other security headers.
- **Hard to lose work.** Drafts autosave and keep snapshots you can restore. Publishing adds a new version instead of overwriting the old one. A deleted article can be restored for 30 days. The database is backed up when the CMS starts and every 24 hours while it runs. A restore first backs up the current data, and the next "更新網站" (Update site) after it takes the site back to what it showed at backup time.
- **Broken content never goes live.** The build checks that the Snapshot is complete (matching versions, every image present) and stops the deploy if anything is off. A failing CI run also stops it. A build of older code never overwrites a newer deployment.
- **Stable URLs.** Articles live at a fixed ULID (`/posts/<docId>/`) or at an English slug set in the CMS (`/posts/<slug>/`). Every URL that went live keeps a redirect page, and giscus comments stay keyed on the ULID, so changing a title or slug breaks neither links nor comments.
- **Reader features.** Code highlighting in light and dark themes, a table of contents, previous and next links, series and related posts, topic and tag pages, an archive with a review of each year, site search (with body snippets that highlight the matched terms), RSS (site-wide and per topic) and JSON Feed, a theme toggle, Open Graph preview images (drawn from the title for articles without a cover), share buttons (Facebook, X, Threads, LINE, with no script from any of them), GitHub pinned repositories and giscus comments.
- **Article syntax.** Beyond Markdown, articles support footnotes (`[^1]`, beside the text on wide screens), callouts (`> [!NOTE]`), images wider than the text (`![caption](image "wide")`) and Mermaid diagrams. Diagrams become SVG at build time, so readers never load Mermaid, and the CMS preview shows them too.
- **Traffic data without tracking readers.** The public site has no analytics or tracking script. Once the site sits behind Cloudflare and Google Search Console, the CMS's "流量數據" (Traffic) page reads daily traffic and search queries from their APIs (optional, see [`docs/analytics.md`](docs/analytics.md)).
- **Images handled for you.** Uploads are identified by their bytes, scaled to at most 1440px wide and re-encoded as WebP, which also strips EXIF data such as a photo's GPS location. Images nothing has referenced for 7 days are removed.
- **Content separate from code.** Content sits in its own private repo with full git history. The code can be public, and the whole frontend could be replaced without touching the content.

### Using the project after `git clone`

You need Docker, [uv](https://docs.astral.sh/uv/), Node.js 22 and Git. The full walkthrough (Windows notes, backup and restore, moving to a new computer) is [`docs/local-setup.md`](docs/local-setup.md), in Traditional Chinese.

#### 1. Just look at the public site (no database)

```sh
git clone https://github.com/<you>/personal-blog.git   # your fork
cd personal-blog/frontend
npm ci
npx playwright install chromium                     # once; the build renders Mermaid diagrams to SVG with it
BASE_PATH= npm run build      # builds out/ from the sample content in sample-site-data/, at the root path
python3 -m http.server --directory out 3000         # open http://localhost:3000/
```

Without `BASE_PATH`, the site is built under `/personal-blog/` (the deploy uses your Pages URL instead). To build from your own content, set `SITE_DATA_DIR=/path/to/content`.

#### 2. Run the CMS locally and write

```sh
cd personal-blog/backend
docker compose up -d --wait                          # PostgreSQL 16, reachable only on 127.0.0.1:5432
cp .env.example .env                                 # fill in CONTENT_REPO, DEPLOY_REPO and CMS_GITHUB_TOKEN later
uv sync
uv run --env-file .env alembic upgrade head          # create the tables
uv run --env-file .env python -m blog.auth           # set the admin password (12+ characters)
(cd ../cms && npm ci && npm run build)
uv run --env-file .env uvicorn blog.api:app --host 127.0.0.1 --port 8000
```

Open <http://127.0.0.1:8000/admin/> and sign in. Keep `--host 127.0.0.1`; do not change it to `0.0.0.0`. After this, start it with `scripts/start.sh`, which backs up, migrates and runs due maintenance first (see [`docs/local-setup.md`](docs/local-setup.md) section 9).

"更新網站" (Update site) also needs your content repo (`CONTENT_REPO`), your fork (`DEPLOY_REPO`) and a GitHub token (`CMS_GITHUB_TOKEN`). [`docs/fork-and-deploy.md`](docs/fork-and-deploy.md) explains how to set them up.

#### 3. Make it your own blog

A fork needs no code changes, only these settings ([`docs/fork-and-deploy.md`](docs/fork-and-deploy.md), in Traditional Chinese, walks from the fork to the first published article):

| Where | What to set |
| --- | --- |
| Your GitHub account | Create a private content repo, by default named `<fork name>-content`, e.g. `you/personal-blog-content` |
| Repo Settings → Pages | Set Source to GitHub Actions. Pages decides the site URL and basePath, custom domains included (see [`docs/site-domain.md`](docs/site-domain.md)) |
| Actions secret `CONTENT_REPO_TOKEN` | A token that can read your content repo |
| Actions variable `CONTENT_REPO` (optional) | Only when the content repo is not named `<fork name>-content` |
| Actions variables `GISCUS_REPO_ID`, `GISCUS_CATEGORY_ID` (optional) | From <https://giscus.app>; without them the site has no comments |
| Actions variable `PINNED_GITHUB_USER` (optional) | Your GitHub login; every page except articles lists its pinned repositories |
| Actions variable `FEEDBACK_REPO` (optional) | The repository where the report-a-mistake link under each article opens an issue; defaults to this fork if it is public and has Issues on |
| `DEPLOY_REPO` in `backend/.env` | Your fork, e.g. `you/personal-blog` |

The default setup runs the CMS locally and deploys the public site to GitHub Pages. See [`docs/portable-cms.md`](docs/portable-cms.md) for API publishing and GitHub App authentication. To run the CMS on a cloud host, see [`docs/cloud-ec2.md`](docs/cloud-ec2.md) (EC2 and Cloudflare) or [`docs/cloud-tailscale.md`](docs/cloud-tailscale.md); [`docs/cms-deployment.md`](docs/cms-deployment.md) covers what both share.

The site name, description, About page and footer are edited in the CMS on the "網站與關於" (Site and About) page. Replace the placeholder `Your Name` before the first release. The site icon and the default share image come from `frontend/public/icon.svg`: replace that file, run `npm run icons` in `frontend/`, and commit the images it writes.

#### 4. Develop and test

CI (`.github/workflows/ci.yml`) runs these three suites on every pull request and on every push to `main` (called from `deploy.yml`):

```sh
# backend: needs PostgreSQL and Node 22 (a contract test runs the frontend's Snapshot parser)
cd backend && uv run ruff check && uv run ruff format --check && TEST_DATABASE_URL=postgresql+psycopg://blog:blog@127.0.0.1:5432/blog_test uv run pytest -n auto

# cms
cd cms && npm ci && npm test && npm run build
npx playwright install chromium && npm run test:e2e   # browser tests; need PostgreSQL and uv, and recreate the database blog_e2e

# frontend: builds from the sample content in frontend/sample-site-data
cd frontend && npm ci && npm test && npm run typecheck && npm run build
```

After the frontend build, CI also checks links, page and image weight, accessibility (axe) and browser tests, and runs Lighthouse for performance-related changes. The thresholds are in `frontend/quality-budget.json`; [`frontend/README.md`](frontend/README.md) shows how to run them locally.

While working on the CMS UI, run `npm run dev` in `cms/`. Vite forwards `/api` to the backend on `127.0.0.1:8000`.

A merge into your fork's `main` redeploys the site when it changes `frontend/`, `.nvmrc` or `deploy.yml`; other merges run CI only. To contribute, see [`CONTRIBUTING.md`](CONTRIBUTING.md). Details for each part: [`backend/README.md`](backend/README.md), [`frontend/README.md`](frontend/README.md), [`cms/README.md`](cms/README.md).

#### 5. Keep your fork up to date

A fork does not update itself. You pull in new versions of the original repo. When the original repo publishes a release, `scripts/start.sh` prints a one-line notice at start-up (see below).

1. On your fork's page, press **Sync fork** → **Update branch**. Or run:

   ```sh
   gh repo sync <you>/personal-blog -b main
   ```

   Or use git. The first time, add the original repo as a remote:

   ```sh
   git remote add upstream https://github.com/Hack-Ray/personal-blog.git
   git fetch upstream
   git checkout main
   git merge upstream/main
   git push origin main
   ```

2. Pull the update locally, update the packages and restart ([`docs/local-setup.md`](docs/local-setup.md) section 9):

   ```sh
   git pull
   cd backend && uv sync && (cd ../cms && npm ci && npm run build) && scripts/start.sh
   ```

   `start.sh` backs up before it runs new migrations, so a migration problem can be undone.

Recommendations:

- Keep your fork's `main` identical to the original repo and put your own changes on another branch. After a sync, run `git rebase main`. This keeps syncs free of conflicts. When Sync fork finds a conflict, GitHub asks you to resolve it locally.
- A sync to your fork's `main` is a push. It redeploys your site when it changes `frontend/`, `.nvmrc` or `deploy.yml`.
- Before you update, read the upgrade notes in [`CHANGELOG.md`](CHANGELOG.md) for settings to change. To get notified, press **Watch → Custom → Releases** on the original repo.

The notice from `start.sh` only prints a message. It never changes your code. It asks GitHub for the latest release of `Hack-Ray/personal-blog` and prints only when that release is newer than the version in `backend/pyproject.toml`. When you are offline or the request fails, it prints nothing, and it waits at most 3 seconds. To check another repo, set `UPDATE_CHECK_REPO=<owner>/<repo>` in `backend/.env`. Set it to `off` to turn the check off.

## License

[MIT](LICENSE)
