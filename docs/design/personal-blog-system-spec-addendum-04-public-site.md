# Personal Blog — Addendum 04：Public Site

> **這是設計紀錄，不是教學。** 記錄需求與架構決策及其理由；實際行為以程式碼為準。要建立自己的部落格請看 [`fork-and-deploy.md`](../fork-and-deploy.md)。

> **基線**：[Baseline v1.0](./personal-blog-system-spec-baseline-v1.0.md)，[Addendum 02](./personal-blog-system-spec-addendum-02-publishing-pipeline.md)
> **日期**：2026-10-20 起
> **Status 說明**：標為 Accepted (delegated) 的決策，由作者授權採用設計建議，作者可隨時推翻。

## Decisions

### FE-001：Sitemap、canonical 與文章 metadata

- **Status**：Accepted (delegated)
- **Context**：Baseline 7.1（封存頁 noindex、不列入 Sitemap）。
- **Decision**：
  - Build 時產生 `sitemap.xml`：首頁、文章列表與各分頁、歸檔與年度回顧、關於頁、分類總覽、所有 published 文章、Topic 與 Tag 頁，有系列時再加上系列總覽與各系列頁。Archived、不存在的文章、轉址頁與只有 1 篇文章的 Tag 頁不列入。`lastmod` 是文章的更新時間（沒更新過就是發布時間）；列表、歸檔與分類頁用其中最晚的一個；關於頁沒有時間資料，不輸出。
  - 每頁有 canonical URL。絕對網址由 `SITE_ORIGIN` 加 basePath 組成，兩者由部署環境提供（FE-014）。文章網址見 FE-015。
  - 文章頁有 description（有摘要時用摘要，否則是 Markdown 轉純文字的前 120 字，FE-011）與 Open Graph article metadata。
  - 首頁、文章列表各分頁、Topic、Tag 與系列頁有 JSON-LD `CollectionPage`，內含依顯示順序列出文章名稱與網址的 `ItemList`。
  - 封存頁 `noindex`；只有 1 篇文章的 Tag 頁內容與文章重複，設 `noindex, follow`，有第 2 篇後自動恢復；沒有資料時的動態路由佔位頁是 404 頁並且 `noindex`。
- **Consequences**：`robots.txt` 見 FE-014；網站不在網域根路徑時爬蟲讀不到它。

### FE-002：純靜態文章搜尋

- **Status**：Accepted (delegated)
- **Context**：Baseline 3.1。
- **Decision**：
  - Build 時產生兩種搜尋檔案。`search-metadata.json` 含 published 文章的標題、Topic、Tags、發布日期與內文前 160 字。`search-data/<年>-<hash>/chunk.json` 依台北時間的發布年份各一份，含該年文章的完整搜尋文字。搜尋文字是摘要加純文字內文（不含程式碼區塊），最多 5000 字，在全形標點與空白處切成片語，每個片語只留一次，保留原文的大小寫與片語後的分隔符號（FE-020）。兩種檔案的 `version` 是 2。
  - 使用者點進搜尋框或進入 `/search/` 時先下載 `search-metadata.json`，再由新到舊依序下載各年份內文。每載完一年，結果就自動更新並重新排序。下載失敗時保留已有結果，可以從失敗的年份重試。滑鼠移到搜尋框時就先下載 `search-metadata.json`；不在每頁閒置時預先下載，因為大多數的瀏覽不會用到搜尋。
  - `/search/` 頁在瀏覽器中搜尋：所有關鍵字都必須出現；不分大小寫的子字串比對（瀏覽器端轉小寫），中文不需斷詞；標題命中 > Topic／Tag 命中 > 內文命中，同分時較新的在前。`?q=` 與輸入同步。全部載完仍沒有結果時，建議文章最多的 5 個 Topic 與最新 5 篇文章。頁首的下拉選單可用上下鍵在搜尋框與結果之間移動、Enter 開啟、Esc 關閉並回到搜尋框。搜尋頁有結果時可以按 Topic 篩選；新關鍵字在選中的 Topic 沒有結果時，回到顯示全部。搜尋框空白時，下拉選單列出最近 5 個搜尋詞，可以清除；只存在瀏覽器的 `localStorage`，打開某個結果或按 Enter 才會記下，不會記下打到一半的字。結果的片段與關鍵字標示見 FE-020。
  - 不需要後端，不新增套件。
- **Consequences**：第一次搜尋只需要等小索引，舊文章的內文命中會晚一點出現。總下載量仍隨文章數成長；若要再縮小，可改用只下載相關片段的搜尋套件。

### FE-004：文章列表顯示第一張圖片與摘要

- **Status**：Confirmed（使用者 2026-10-20 指定）
- **Context**：只有標題與 metadata 的文章列表看不出文章內容。
- **Decision**：
  - 首頁、文章列表、Topic 頁與 Tag 頁的每篇文章顯示摘要與縮圖。
  - 摘要沿用 FE-001 的 description，畫面上最多顯示三行，超過以省略號截斷。
  - 縮圖是文章的封面（FE-011）；沒有封面時是文章中第一張上傳圖片（`images/` 引用），略過程式碼區塊內的圖片與外部網址圖片。沒有圖片的文章用主題的顏色加上標題第一個字代替；顏色由主題 slug 算出，同一個主題永遠是同一色。
  - 列表的日期在 7 天內時顯示「今天」「昨天」「3 天前」，滑鼠停在上面顯示完整日期；依台北時間的日曆日計算。由瀏覽器計算，因為 build 時寫入的文字會過期；HTML 內與沒有 JavaScript 時是完整日期。
  - 還沒有文章、主題、標籤或系列時，列表的位置顯示插圖、說明與可以去的頁面。
  - 縮圖寬 160px（螢幕寬 480px 以下為 96px），16:10 裁切，延遲載入。首頁在寬螢幕（至少 700px）改成兩欄卡片，圖片在上方；置頂文章佔滿兩欄。
  - `/posts/` 列表上方有文章最多的 8 個主題的連結，超過 8 個時最後是「所有主題」。
  - 卡片捲進畫面時往上滑到定位（CSS scroll-driven animation）。不淡入，因為停在畫面邊緣的卡片會看不清楚；偏好減少動態的讀者與不支援的瀏覽器直接顯示。
- **Consequences**：列表使用 build 時產生的 704px 縮圖（FE-011）。

### FE-005：程式碼高亮、上下篇導覽、頁尾與 RSS

- **Status**：Confirmed（使用者 2026-10-21 指定）
- **Context**：程式碼區塊沒有語法高亮，文章讀完後沒有下一步，網站也沒有頁尾或訂閱方式。
- **Decision**：
  - 程式碼高亮在 build 時由 `shiki` 產生（固定版本），雙主題 `github-light-high-contrast`／`github-dark-default`（對比度見 FE-021），以 CSS 變數跟隨深淺色主題（FE-008），不增加瀏覽器端 JavaScript。支援的語言是固定清單（ts、tsx、js、jsx、json、bash、sh、python、go、rust、java、c、cpp、csharp、sql、yaml、html、css、markdown、diff、dockerfile）；未知或未標示的語言以跳脫後的純文字顯示。
  - 文章頁底部顯示上一篇（較舊）與下一篇（較新），依發佈時間在已發佈文章中排序，各是一張有縮圖的卡片，手機上下堆疊；封存文章頁不顯示。
  - 頁尾有 RSS 連結；頁尾文字與其他連結見 FE-010。
  - `/feed.xml` 為 RSS 2.0，內容是最新 20 篇已發佈文章（標題、連結、發佈時間、FE-001 的摘要、Topic，以及 `content:encoded` 的全文）。全文由文章頁的 HTML 轉成適合閱讀器的樣子（`content/feed-html.ts`）：網址都是絕對網址，拿掉按鈕、圖示、class 與語法色，Mermaid 圖換成連回文章的連結。`lastBuildDate` 取最新文章的發佈時間而不是 build 時間，讓輸出可重現。每頁 `<head>` 帶 feed 的 autodiscovery 連結。
  - 每個主題另有 `/topics/<slug>/feed.xml`，格式與 `/feed.xml` 相同，只有該主題的最新 20 篇。主題頁有訂閱連結，`<head>` 也帶這個 feed 的 autodiscovery 連結。
  - `/feed.json` 是 JSON Feed 1.1，文章、id 與全文和 `/feed.xml` 相同，給不讀 RSS 的工具使用。只在 `<head>` 提供 autodiscovery 連結，頁面上不另外放按鈕，避免讀者要在兩種格式中選擇。
- **Consequences**：build 時多載入 shiki 與語法檔，build 時間略增；清單外的語言不會高亮，需要時再擴充清單。Feed 原本只放摘要，2026-12 起附全文，讀者可以在閱讀器內讀完。

### FE-006：giscus 留言

- **Status**：Confirmed（使用者 2026-10-21 指定）
- **Context**：Baseline 3.2、3.3 已決定留言交給 giscus，對應方式待定。
- **Decision**：
  - 已發布文章底部載入 giscus；封存頁不顯示。討論串所在的 repo 與分類由 Actions variables 設定（FE-014）。
  - mapping 用 `specific`，字串是文章的 `doc_id`，並開啟嚴格匹配。改標題、網域或 basePath 都不會換到另一個討論串。
  - 主題跟隨系統深淺模式，介面語言 zh-TW，延遲載入。
  - repo 或分類的 ID 沒有設定時不顯示留言區。
  - giscus 載入後，留言區上方有一句話邀請讀者用 GitHub 帳號留言；載入失敗時不顯示。
- **Consequences**：討論串在第一則留言時由 giscus 建立，標題就是 `doc_id`。留言者需要 GitHub 帳號。

### FE-007：關於頁內容由 CMS 編輯

- **Status**：Confirmed（使用者 2026-10-21 指定）
- **Context**：Baseline 3.1 的個人介紹／作品集。作者希望和文章一樣在 CMS 編輯，不必改程式碼。
- **Decision**：
  - `/about/` 頁讀取 Snapshot 根目錄的 `profile.json`：名字、標語、所在地、頭像、自我介紹、最近在做的事、連結、經歷、作品；空的清單不顯示該區塊。經歷以垂直時間軸顯示。
  - 頁面頂部是個人卡片：頭像、名字、標語、所在地與連結按鈕，`mailto:` 連結用主要按鈕樣式。`avatar` 是 `images/<id>`，和 `location` 都可省略；沒有頭像時顯示網站圖示。文章頁的作者列用同一張圖。
  - 作品是一張張卡片：封面圖在桌面放在文字右側、手機放在上方，沒有封面圖的卡片只有文字。作品有網址時整張卡片可點，滑過會浮起。標籤超過 8 個時收在「+N」，展開後可再收合。
  - 自我介紹是 Markdown，以文章相同的 renderer 產生，可引用 `images/` 圖片。
  - 前端解析的嚴格程度與文章相同：名字、連結名稱、經歷職稱、作品名稱不可空白；連結與作品網址必須是 `https://` 或 `mailto:`；作品沒有網址時省略 `url`；作品可另有一行 `outcome`（挑戰與成果）、`demo` 與 `source` 兩個連結，以及封面圖 `cover`（`images/<id>`），都可省略；自我介紹引用的圖片、頭像與封面圖必須存在。不符合時 build 失敗、不部署。
  - 自我介紹之後可有「最近在做的事」（`now: {text, updated_at}`，Markdown，可省略），寫目前在做的事或使用的工具，並顯示這段文字的更新日期，讓讀者知道內容多舊。放在關於頁而不是獨立的 `/now/`：內容只有幾行，獨立頁面需要另一個導覽入口。連結可用 `/about/#now`。圖片與網址規則和自我介紹相同。
  - Snapshot 沒有 `profile.json` 時（例如 `test-fixtures/empty-site-data`），使用預設內容（名字 Hack-Ray、GitHub 連結）。
  - CMS 新增「關於」頁，以「儲存」按鈕明確存檔，不自動儲存。修改要到「網站發布 → 更新網站」才會上線。後端與匯出規則見 Addendum 03 BE-017。
- **Consequences**：介紹的修改不需要改程式碼。預設內容同時存在於 migration 0008 的 seed 與 `frontend/src/content/parse.ts`，後端測試檢查兩者一致。

### FE-008：分享預覽、閱讀時間、目錄與手動深淺色

- **Status**：Confirmed（使用者 2026-10-21 指定）
- **Context**：文章貼到社群沒有預覽圖，長文沒有導覽，深淺色只能跟隨系統。
- **Decision**：
  - 分享預覽：`og:image` 的規則見 FE-017 與 FE-022。全站 `og:site_name` 為網站名稱（FE-009）、`og:locale` 為 `zh_TW`，非文章頁的 `og:type` 為 `website`；文章頁自己的 `openGraph` 會取代而不是合併 layout 的設定，所以由 `siteOg()` 展開帶入。
  - 閱讀時間：只顯示在文章頁的 metadata 列，格式「約 N 分鐘」；中日韓字元每分鐘 400 字，其他文字每分鐘 200 詞，只計純文字（不含程式碼區塊與圖片），無條件進位、最少 1 分鐘。CMS 編輯器在 Markdown 欄位上方顯示同一算法的閱讀時間與字數（每個中日韓字元、每個其他詞各算一字）；`plain-text.ts` 與 `reading.ts` 在 CMS 有副本，測試會比對兩邊一致。
  - 目錄：renderer 為 h2、h3 產生固定 `id`（保留中文、英文轉小寫、空白轉 `-`、移除標點，重複時加 `-2`、`-3`）。文章至少有 3 個 h2／h3 時，顯示「目錄」：寬螢幕固定在文章左側，其他螢幕按「目錄」從底部滑出；h3 縮排在 h2 之下，目前的一節有強調色的線，讀過的用次要文字色；連結為純 `#id`，不受 basePath 影響。跳到某個標題時，該標題的底色短暫變成淡強調色（約 2 秒後淡去）。每個 h2、h3 後面有 `#` 連結（滑過標題或鍵盤聚焦時顯示，觸控裝置一直顯示），點擊會跳到該節並複製網址（不含查詢字串），短暫顯示「已複製」；沒有 JavaScript 或 Clipboard API 時仍是一般連結。`#` 由 CSS 產生，不會混進標題文字。
  - 手動深淺色：頁首「關於」之後的按鈕打開選單，直接選跟隨系統、淺色或深色；選擇存在 `localStorage`，以 `<html data-theme="light|dark">` 套用，沒有屬性即跟隨系統。`<head>` 內的小段 inline script 在繪製前套用，避免閃爍。giscus 初始主題依選擇計算，切換時以 `postMessage` 通知 iframe。
  - 頁首導覽列固定：導覽列（連結、搜尋框、深淺色按鈕）捲動時停在畫面頂端，網站名稱隨頁面捲走；背景半透明加模糊。寬度或高度 480px 以下的螢幕往下捲時導覽列收起，往上捲、鍵盤焦點進入導覽列時出現；搜尋框或色彩選單打開時不收起（`header-nav.tsx`）。`--nav-height` 記錄導覽列高度，用於 `main` 內元素的 `scroll-margin-top`（不用 `html` 的 `scroll-padding-top`，否則在導覽列的搜尋框打字會讓頁面往上捲；Next.js 換頁時只看 `scroll-padding-top` 判斷頁首是否被遮住，所以由 `scroll-to-top.tsx` 在點連結換頁後捲到頂），錨點與鍵盤焦點不會被遮住；改動導覽列高度時要同步修改，e2e 會檢查標題落點。
- **Consequences**：多了一段 inline script 與一個 client 元件；`localStorage` 不可用時（無痕模式等）退回跟隨系統。

### FE-009：網站名稱與簡介由 CMS 編輯

- **Status**：Confirmed（使用者 2026-10-21 指定）
- **Context**：網站名稱與 RSS 的頻道說明若寫在前端程式碼，修改需要改程式碼並重新部署。
- **Decision**：
  - `profile.json` 新增 `site: {title, description}`，與關於頁一起由 CMS 編輯、經同一條 Snapshot 流程發布（FE-007、Addendum 03 BE-017）。
  - `title`（網站名稱）不可空白；`description`（網站簡介）可為空字串。
  - 網站名稱用於：預設頁面標題與標題範本（`文章 | <網站名稱>`）、頁首的網站名稱、RSS 自動探索 `<link rel="alternate">` 的 `title`、`og:site_name`、RSS 頻道的 `<title>`。
  - 網站簡介不為空時，作為 layout 的 `description` meta（首頁與沒有自己 description 的頁面沿用）與 RSS 頻道的 `<description>`。RSS 2.0 要求頻道一定要有說明，所以簡介為空時 RSS 改用網站名稱。
  - 首頁以網站名稱為 `h1`，網站簡介不為空時顯示在其下方，旁邊是網站圖示（`icon.svg`，不用作者頭像），下面是「看文章」與「關於我」兩個按鈕，再接「最新文章」`h2` 與文章列表。
  - 網站別名（`site.aliases`，可省略）是網站名稱的其他寫法，只輸出成首頁 WebSite JSON-LD 的 `alternateName`，不顯示在頁面上。
  - `site` 在檔案中可省略：沒有 `profile.json`，或 `profile.json` 沒有 `site` 時，使用 `{title: "Personal Blog", description: ""}`。`site` 不是物件、名稱空白或欄位型別錯誤時 build 失敗。
  - CMS 的「網站與關於」頁（路由 `#/profile`）最上方是「網站」區塊，有「網站名稱」與「網站簡介」等欄位；驗證、未儲存提示與 409 衝突處理和頁面其他欄位相同。
- **Consequences**：
  - 預設值同時存在於後端 `blog/profile.py` 的 `DEFAULT_SITE_TITLE` 與 `frontend/src/content/parse.ts` 的 `DEFAULT_SITE`；後端測試以前端 parser 解析匯出的 `profile.json`，檢查兩者一致。

### FE-010：分類總覽、相關文章、程式碼複製、圖片放大與頁尾

- **Status**：Confirmed（使用者 2026-10-21 指定）
- **Context**：第二輪擴充清單的推薦五項。
- **Decision**：
  - 分類總覽：新增 `/topics/`、`/tags/` 與 `/series/`，每個主題、標籤或系列一張卡片，有已發布文章數與最新一篇的標題，依篇數多到少、同數依名稱排序。各頁頂部可互相切換（沒有任何系列時不顯示「系列」），頁首導覽新增「分類」連到 `/topics/`；頁首會標示目前所在區塊（文章頁與歸檔算「文章」，標籤與系列算「分類」）；寬度 480px 以下導覽列只有一列，搜尋框縮成圖示，點開後蓋住整列；`/search/` 沒有別的搜尋框，所以在那裡保持展開並獨立一列。
  - 相關文章：文章頁內文之後顯示最多 3 篇「相關文章」，各是一張有縮圖的小卡片。同系列 3 分、同主題 2 分、每個共同標籤 1 分，0 分不列入，同分時較新的在前；build 時計算。
  - 程式碼複製：每個程式碼區塊上方有一列，右側是語言名稱（取自 Shiki 的語言清單，例如 `ts` 顯示 TypeScript；不認得的語言照作者寫的顯示，沒標示就不顯示）與複製圖示按鈕，不會蓋住程式碼。複製成功時圖示變成勾勾，失敗時顯示「複製失敗」。按鈕在 HTML 中預設 `hidden`，瀏覽器支援 Clipboard API 時才由 client 元件顯示。
  - 圖片：段落中只有一張圖片且 alt 不為空時輸出 `<figure>`，alt 作為 `<figcaption>`。內文圖片延遲載入；不在連結內的圖片點擊後以 `<dialog>` 放大，點擊或 Esc 關閉。圖片的 alt 與 title 在輸出前跳脫（marked 預設不跳脫 alt）。關於頁的自我介紹適用相同行為。
  - 頁尾：`profile.json` 的 `site` 新增 `footer`（上限 200 字，可空白）。不為空時頁尾顯示此文字，空白時顯示「© 年份 名字」。頁尾的「連結」欄是關於頁的連結清單。清單的每個連結前有圖示，依網址的網站決定（`content/brand.ts`；認得 GitHub、LinkedIn、X、Facebook、Threads、LINE 與 email，其他是一般連結圖示），不需要在 CMS 設定。沒有 `footer` 鍵時視為空白。CMS「網站與關於」的「網站」區塊有「頁尾文字」。
- **Consequences**：頁尾沒有寫死的名字或連結，fork 的人在 CMS 修改即可。

### FE-011：文章摘要、封面、系列、置頂、更新日期與瀏覽輔助

- **Status**：Confirmed（使用者 2026-10-21 指定）
- **Context**：第二輪擴充清單的「公開網站」一組。
- **Decision**：
  - 文章檔有可省略的鍵（BE-018）：`updated_at`、`excerpt`、`cover`、`series: {slug, name}`、`pinned_at`。沒有設定時不輸出，`schema_version` 為 1。`cover` 必須是文章 Markdown 中的 `images/` 圖片，否則 build 失敗。
  - 摘要：有 `excerpt` 時用於列表、meta description、分享預覽與 RSS，並併入搜尋內容；沒有時沿用自動擷取的前 120 字。
  - 封面：有 `cover` 時取代「第一張上傳圖片」規則（FE-004、FE-022），用於列表縮圖與 `og:image`。
  - 縮圖：build 時以 sharp 為每張點陣圖產生寬 704px 的 WebP（首頁卡片約 350px 寬，高密度螢幕需要兩倍） 到 `thumbs/`，列表使用縮圖；SVG 直接使用原圖。sharp 是明確的 devDependency，固定版本。
  - 內文圖片：build 時另外產生 480、800、1120px 寬的 WebP 與 AVIF（含原寬度）到 `resized/`，以 `<picture>` 與 `srcset` 輸出，瀏覽器依螢幕選擇；`src` 仍是原圖，點開放大也用原圖。比原圖大的 WebP 不輸出；原寬度的 AVIF 沒有比較小，或圖片超過 1440×2880 像素（編碼太久）時，該圖不用 AVIF。SVG 與動畫不產生。
  - 更新日期：文章頁的 metadata 列在發布日期後顯示「更新於」；sitemap 的 `lastmod` 與 `article:modified_time` 使用更新時間。列表不顯示更新日期。
  - 過時提示：文章最後一次發布或更新滿 2 年時，文章頁頂部下方顯示最後更新日期與「部分內容可能已經過時」。build 時判斷，所以滿 2 年後的第一次部署才出現；更新文章後消失。
  - 系列：文章頁標題下方顯示系列名稱、本篇是第幾篇與進度條，展開後是全部篇目（依發布時間由舊到新）與系列頁的連結，本篇不加連結。
  - 置頂：首頁先列出置頂文章（最近置頂的在前，標「置頂」），再列出最新 6 篇未置頂文章。置頂文章用加框的大卡片，封面橫跨整張卡片（build 時只為置頂文章的封面與文章頁頂部的封面產生寬 1440px 的 WebP 到 `banners/`）。`/posts/` 不受影響。
  - 從系列開始讀：首頁文章列表之後列出最多 3 個有 2 篇以上已發布文章的系列（最近更新的在前），各連到系列頁與第一篇，給第一次來的讀者。不需要在 CMS 設定；沒有這樣的系列時不顯示。
  - 分頁：`/posts/` 每頁 10 篇，第 2 頁起為 `/posts/page/<n>/`，只有一頁時不顯示分頁列。分頁列有上一頁、下一頁與頁碼：第一頁、最後一頁、目前頁與它的前後各一頁，中間省略的以「…」表示。`/posts/` 不切換排序；Baseline 3.1 的新到舊／舊到新排序由歸檔頁提供。
  - 歸檔：`/archive/` 依年、月分組列出所有已發布文章（以台北時間判斷年月），可切換新到舊／舊到新；`/posts/` 頂部有連結。歸檔與各分頁加入 sitemap。每頁頁尾也有「歸檔」連結；頁首導覽不放，以免手機的一列放不下。
  - 年度回顧：有文章的每一年有一頁 `/archive/<year>/`，從歸檔的年份標題下方連過去。內容是該年的篇數與總字數、各主題與系列的篇數、依月份的文章列表，以及分享按鈕與前後年份的連結。全部由 Snapshot 算出，不需要在 CMS 設定；當年的頁面隨著每次更新網站而增加。流量數字不公開，所以不列出熱門文章。
  - 閱讀進度與回到頂端：文章頁頂端有細進度條；捲動超過一個畫面高度後右下角出現回到頂端按鈕，使用者偏好減少動態時不使用平滑捲動。
  - 內文行長：文章內文的字級隨視窗寬度從 16px（480px 以下）放大到 18px（約 750px 以上），內容欄維持 720px，所以一行最多 40 個全形字。用字級而不是縮窄內文，讓文字、程式碼、表格與圖片左右對齊；不用 `ch`，因為它依各平台字型的「0」寬度，全形字則固定是 1em。程式碼是內文的 0.875 倍（手機 14px）。
  - 行高：內文 1.8、列表 1.7、表格與程式碼 1.6、標題 1.3；文章以外的介面維持 1.7。
  - 標題留白：內文標題上方的空白比下方大，讓標題跟著它後面的段落；緊接在另一個標題之後、在內文或提示框開頭時不加大。
  - 樣式依區塊分檔放在 `src/app/styles/`，`globals.css` 只決定載入順序與層級（`@layer`）：`base`（變數與元素預設）、`components`（按鈕與各區塊）、`utilities`（觸控、列印、捲動動畫、Windows 高對比）。後面的層一定蓋過前面的層，不看選擇器權重，所以元素預設（例如 `a:hover` 的顏色）不會蓋過元件；元件滑過時要變色就要自己寫。
  - 顏色：共用的顏色變數都在 `src/app/styles/tokens.css`，各寫一次，用 `light-dark(淺色, 深色)`，依 `color-scheme` 選用。build 時由 Lightning CSS 改寫成舊瀏覽器也能用的寫法。讀者要求較高對比（`prefers-contrast: more`）時，次要文字與邊框加深；Windows 高對比模式會拿掉底色，所以只靠底色表示的標記（目前頁面、時間軸圓點、閱讀進度）改用系統色。
  - 切換色彩模式時用 View Transitions 淡入；不支援的瀏覽器與偏好減少動態的讀者直接切換。
  - 換頁時新頁面淡入（0.2 秒），導覽列不動；文章的圖片從列表的卡片移到文章頁頂部的封面（0.3 秒）。圖片用 React 的 `<ViewTransition>`，因為站內連結是 client 端換頁，CSS 的 `@view-transition` 只作用於整頁載入。整頁淡入不用 View Transitions，因為參與的元素在動畫結束前點不到。瀏覽器的上一頁與下一頁不移動圖片，才能還原捲動位置；不支援的瀏覽器不移動圖片，偏好減少動態的讀者直接換頁。
  - 頁尾：網站名稱與簡介、網站內的連結、作者的連結各一欄，手機上簡介獨佔一列。最下方是頁尾文字、網站更新日期（build 的日期）與「回到頂端」。
  - 麵包屑：文章標題上方是「首頁 / Topic」，不重複列出文章標題；JSON-LD 的 `BreadcrumbList` 仍包含文章。
  - 中英文混排：用 CSS `text-autospace` 在中文與英文字母、數字之間加細空隙，不改變文字內容，複製與搜尋不受影響；不支援的瀏覽器照原樣顯示。程式碼、圖表與註腳編號不加。
  - 程式碼字型：依序用各系統內建的等寬字型（`--font-mono`），不下載字型；關閉連字，`=>`、`!==` 照原本的字元顯示。中文字型排在 `monospace` 之後，因為它們的英文字母不等寬。
  - 外部連結：內文中 `http(s)://` 開頭、且不是本站網址的連結在新分頁開啟（`rel="noopener noreferrer"`），文字連結後加 ↗；只包住圖片的連結不加標記。
  - 文章頁頂部：依序是 Topic chip、標題、作者寫的摘要（沒有寫就不顯示，避免重複內文開頭）、網站圖示與作者名稱、日期與閱讀時間、標籤、作者選的封面（`banners/`，2:1）。內文開頭就是封面圖時不重複顯示。
  - 作者：文章頁頂部顯示作者名稱（`profile.json` 的 `name`），連結到關於頁（`rel="author"`）；列表卡片不顯示。內文之後有作者小卡：圖片、名稱、`headline`（有填寫時）與 RSS 訂閱連結。
  - 回報錯誤：分享按鈕之後有「到 GitHub 回報」連結，在 `FEEDBACK_REPO` 開一個已填好標題與文章網址的 issue；沒有這個值時不顯示。
  - 搜尋快捷鍵：Ctrl+K（Apple 裝置是 ⌘+K）把焦點移到頁首搜尋框，有滑鼠的裝置在空的搜尋框內顯示提示。不用單獨的 `/`，因為 WCAG 2.1.4 要求單一字元的快捷鍵可以關閉或更改。
  - 複製段落連結：用滑鼠的裝置選取內文文字後，下方出現「複製這段的連結」，複製帶有 `#:~:text=` 的網址，打開後瀏覽器捲到那段並標示。瀏覽器只比對完整的詞（中文也是），所以選取範圍會擴大到完整的詞；同樣文字在頁面前面出現過時（例如目錄），加上前文或後文區分。超過 60 字或跨段落時只帶頭尾。程式碼區塊有自己的複製按鈕，不顯示；註腳在網頁載入後才移到側邊，瀏覽器會捲錯位置，也不顯示；手機有系統的選取選單，也不顯示。
  - 404：顯示大字「404」、搜尋框與最新 5 篇文章。最新文章在瀏覽器端從 `latest-posts.json` 讀取，因為每一頁的 payload 都含有 404 頁，在 build 時寫入會讓所有頁面都帶著這份清單。
- **Consequences**：摘要、封面與系列屬於文章版本，修改後要重新發布；重新發布會產生「更新於」。置頂不需要重新發布，下次「更新網站」生效。

### FE-012：CMS 預覽與發布前檢查

- **Status**：Confirmed（使用者 2026-10-21 指定）
- **Decision**：
  - CMS 介面使用公開網站的設計變數（顏色、間距、圓角、陰影、標題大小）、字體與行高，深淺色跟隨系統設定。變數複製在 `cms/src/tokens.css`，測試會確認兩邊的值相同；只有 CMS 需要的顏色（錯誤、成功、圖表）留在 `cms/src/styles.css`。
  - CMS 編輯器與「網站與關於」的預覽使用和公開網站相同的排版（從 `src/app/styles/` 複製 `.article-body` 樣式）、圖說、外部連結標記與 Shiki 主題。Shiki 只載入網站支援的語言與兩個主題，開啟編輯器後才非同步載入；載入前程式碼以純文字顯示。CMS 用 JavaScript regex engine，避免載入 WASM，極少數語法的配色可能與網站略有不同。編輯器的「手機寬度預覽」把預覽內容縮成 390px 手機上的文章寬度（358px，即 `main` 扣掉左右各 16px 的 padding），選擇只保留到重新載入。
  - 發布前檢查：按「發布」時，若沒有 Tag、有圖片沒有替代文字、標題超過 60 字、摘要空白或超過 120 字、超過 500 字卻沒有小標題、有 `http://` 連結或圖片、內文有 `TODO`、留有新增文章時範本的提示文字、封面圖已不在文章中、或站內文章連結（`/posts/…/`）指向不存在、未發布或已封存的文章，先列出提醒並詢問是否仍要發布。提醒不會阻擋發布。編輯時，字數旁也會顯示有幾張圖片沒有替代文字，按「去填寫」跳到那張圖片的 `![]`。
- **Consequences**：預覽與網站的 renderer 是兩份程式碼（`cms/src/markdown/preview.ts` 與 `frontend/src/content/markdown.ts`），修改其一時要同步另一份。

### FE-013：文章不允許原始 HTML，網址採白名單

- **Status**：Confirmed（使用者 2026-10-22 決定）
- **Context**：若 CMS 預覽與公開網站輸出文章裡的 HTML 與 `javascript:` 連結，因為預覽與 CMS 同源，貼上的內容一顯示就能帶著 session 發布或刪除文章。只跳脫 HTML 也不夠，`[x](javascript:...)` 是標準的 Markdown 語法。
- **Decision**：
  - 文章與關於頁介紹裡的原始 HTML 一律跳脫成純文字，包括 `<code>` 等標籤之間寫壞的標籤：瀏覽器仍會執行它們，marked 預設卻原樣輸出。
  - 連結只允許 `https:`、`http:`、`mailto:`、`#` 錨點和相對路徑；圖片只允許 `images/` 開頭的路徑和 `https:`。
  - 其他網址讓 build 失敗（`frontend/src/content/url-policy.ts`），CMS 預覽不輸出、發布前檢查擋下。CMS 另外警告含原始 HTML 的文章。
  - 規則的測試案例放在 `frontend/test-fixtures/url-policy.json`，前端與 CMS 共用。
  - 之後需要嵌入影片或摺疊區塊時，為那一種需求加專用的 Markdown 語法，由 renderer 產生固定的 HTML，不重新開放原始 HTML。
- **Consequences**：作者確認既有文章沒有使用原始 HTML（#27）。

### FE-014：網址、網域與各站設定由部署環境提供

- **Status**：Confirmed（使用者 2026-10-22 與 2026-10-26 決定）
- **Context**：網站的網址與 giscus ID 若寫在程式碼，別人 fork 後必須改程式才能部署，換成自訂網域也要改程式。這個 repo 是公開的，作者的網域與帳號資料不應該寫進程式碼。
- **Decision**：
  - `deploy.yml` 從 `actions/configure-pages` 取得網站的 origin 與 basePath，傳給 build 的 `SITE_ORIGIN` 與 `BASE_PATH`。Pages 設定自訂網域後，下一次部署就使用新網域，不需要改程式。直接 build 時的預設是 `https://example.com` 與 `/personal-blog`。
  - 每個站不同的值都放在 Actions variables 與 secrets：`CONTENT_REPO`（預設 `<repo>-content`）、`GISCUS_REPO`、`GISCUS_REPO_ID`、`GISCUS_CATEGORY`、`GISCUS_CATEGORY_ID`、`FEEDBACK_REPO`、`GOOGLE_SITE_VERIFICATION`、`PINNED_GITHUB_USER`、`LEGACY_SITE_URLS`、`INDEXNOW`。程式碼與文件不寫作者的網域，文件用 `<網域>` 這類替代字。
  - build 產生 `robots.txt`，其中的 sitemap 網址來自這次 build 的 `SITE_ORIGIN`。網站在網域根路徑時，爬蟲才讀得到它。
  - build 也產生 `llms.txt`（<https://llmstxt.org> 的格式）：網站名稱、簡介、每篇已發布文章的標題、網址與摘要，以及關於頁、分類、RSS 與 sitemap 的連結，方便 AI 搜尋與助理引用。內容只來自 Snapshot 與 `SITE_ORIGIN`，網站同樣要在網域根路徑才會被找到。
  - 部署後以 IndexNow 通知 Bing 等搜尋引擎哪些頁面變了（Google 不參加）。build 時比較這次與線上的 `sitemap.xml`，新增、`lastmod` 不同與消失的網址算有變；`deploy` job 確認新版上線後送到 `api.indexnow.org`，一次最多 500 個。金鑰由網站網址算出，寫成 `<金鑰>.txt` 供搜尋引擎核對；它本來就是公開的，所以不需要另外設定。取得線上 sitemap 或通知失敗都不影響部署。Actions variable `INDEXNOW` 設為 `off` 時不通知。
  - `LEGACY_SITE_URLS` 列出舊站的根網址。build 時，Markdown 連結中指向舊站的部分改成新站的相對網址，內容 repo 不改寫。
  - RSS 的 `<guid>` 是 `urn:ulid:<docId>`，換網域或 basePath 都不會變。
  - 自訂網域接 CDN 時，先讓 Pages 以自訂網域取得憑證並開啟 Enforce HTTPS，再開 CDN proxy，SSL 用 Full (strict)。CDN 不快取 HTML 與 JSON，所以部署後不需要清除快取；圖片沿用 Pages 的 10 分鐘快取，部署後最多 10 分鐘內可能看到舊圖。步驟在 `docs/site-domain.md`，以 Cloudflare 為例。
- **Consequences**：fork 的人只要設定 variables 就能部署（[`fork-and-deploy.md`](../fork-and-deploy.md)）。CSP 的套用方式見 FE-018。

### FE-015：文章可以使用英文 slug 網址，舊網址留下轉址頁

- **Status**：Confirmed（使用者 2026-10-26 指定）
- **Context**：Baseline 4.1。ULID 網址穩定，但讀者看不出文章在講什麼，分享時也不好看。
- **Decision**：
  - 作者可以在 CMS 替文章設定英文 slug，公開網址變成 `/posts/<slug>/`；沒有設定時仍是 `/posts/<docId>/`。slug 由作者手動輸入，CMS 不呼叫任何翻譯或 AI 服務。
  - slug 與置頂一樣屬於文章、不進版本：欄位失焦就儲存，下一次「更新網站」生效，不需要重新發布。格式、唯一性與保留字見 Addendum 03 BE-023。
  - 實際上線過的網址，換成新網址後會留下轉址頁。GitHub Pages 不能回傳 301，所以轉址頁是 `noindex`、canonical 指向新網址，並以 `<meta http-equiv="refresh">` 立即轉到新網址。沒有上線過的網址不產生轉址頁，避免每篇文章都多一頁 docId 轉址頁。轉址頁不進 sitemap。
  - giscus 的 mapping 與 RSS 的 `<guid>` 仍以 `doc_id` 為鍵，換 slug 不會換到另一個討論串，閱讀器也不會重複顯示。
  - 站內所有文章連結都經過 `postPath()`（`frontend/src/content/queries.ts`）。`search-metadata.json` 與 `latest-posts.json` 直接帶好 `path`，client 元件不需要知道 slug 規則。
  - manifest 的每篇文章可帶 `slug` 與 `redirect_from`。前端 parser 檢查格式，並檢查任一個 `/posts/<片段>/` 只屬於一篇文章，否則 build 失敗。
- **Consequences**：改 slug 後，舊網址要經過一次轉址才到文章，搜尋引擎也要重新收錄新網址。`doc_id` 仍是文章的身分。

### FE-016：文章頁的分享按鈕

- **Status**：Confirmed（使用者 2026-10-26 至 2026-10-27 指定）
- **Context**：讀者要分享文章只能自己複製網址。Instagram 沒有網頁分享網址，不列入。
- **Decision**：
  - 已發布文章的留言區上方有一列分享按鈕：Facebook、X、Threads、LINE，最後一顆在支援 Web Share API 的觸控裝置上是「更多分享方式」，其他情況是「複製連結」。
  - 分享網址由 `frontend/src/content/share.ts` 產生，只是一般連結，不載入任何平台的 SDK 或追蹤程式。分享的是文章的 canonical 網址。
  - 圖示是內嵌的 Simple Icons（CC0）SVG，不另外下載。
  - 手機的 Facebook App 會攔下 facebook.com 連結，並丟掉要分享的網址。所以觸控裝置支援 Web Share API 時，Facebook 按鈕與「更多分享方式」都打開系統分享選單。電腦的瀏覽器不支援 clipboard 時不顯示「複製連結」。
  - 傳給 `navigator.share` 的是網址與標題。只傳網址不會讓 iOS 分享選單顯示網站圖示（#86 試過後以 #87 還原）。
- **Consequences**：iOS 分享選單上方的預覽由系統決定。從 `navigator.share` 開啟時通常顯示指南針圖示；只有 Safari 自己的分享按鈕會顯示 `og:image` 或 touch icon。系統分享選單中 App 的排列順序由作業系統控制。

### FE-017：網站圖示與預設分享圖

- **Status**：Confirmed（使用者 2026-10-27 指定）
- **Context**：網站需要 favicon，分享到社群或 iOS 分享選單的頁面需要預覽圖。
- **Decision**：
  - 圖示的來源只有 `frontend/public/icon.svg`。`npm run icons`（`frontend/scripts/make-icons.ts`）由它產生 `favicon.ico`、180×180 的 `apple-touch-icon.png` 與 1200×630 的 `og-default.png`，產生的檔案一起 commit，build 不重新產生。
  - layout 宣告 `favicon.ico`、SVG 圖示與 touch icon，路徑都加上 basePath。
  - 首頁、列表等非文章頁的 `og:image` 是 `og-default.png`，`twitter:card` 為 `summary`。文章頁的分享圖見 FE-022。
- **Consequences**：fork 的人換掉 `icon.svg` 並執行 `npm run icons`，就能換成自己的圖示與預設分享圖。

### FE-018：CSP 寫在每個 HTML 的 meta，CDN 只加固定標頭

- **Status**：Confirmed（使用者 2026-10-27 同意加上 CSP）
- **Context**：GitHub Pages 不能設定回應標頭。逐頁的 CSP 標頭含 inline script hash，每次部署都會變；Cloudflare 的 Transform Rules 是固定規則，要逐頁套用得寫 Worker 並在每次部署後同步，還會在 HTML 與設定不同步的那段時間擋掉 script。
- **Decision**：
  - build 在每個 HTML 的 charset 之後插入 `<meta http-equiv="Content-Security-Policy">`，政策由 `frontend/src/tooling/cdn-headers.ts` 依該頁的 inline script 計算。script 只允許 `'self'`、`https://giscus.app` 與該頁 inline script 的 SHA-256；`style-src` 保留 `'unsafe-inline'`，並允許 giscus 載入自己的樣式表（`https://giscus.app/default.css`）；`img-src` 允許 `https:` 與 `data:`；`connect-src` 只有 `'self'`；`frame-src` 只有 giscus；`object-src 'none'`、`base-uri 'self'`、`form-action 'self'`。
  - meta 不支援 `frame-ancestors`。`frame-ancestors 'none'`、`X-Content-Type-Options: nosniff`、`Referrer-Policy: strict-origin-when-cross-origin` 是每個回應都一樣的固定標頭，由 CDN 加上（Cloudflare 用一條 Response Header Transform Rule）。步驟在 `docs/site-domain.md`。
  - e2e 測試在沒有任何回應標頭的靜態伺服器上執行，所以也檢查 meta CSP：頁面沒有 CSP 違規，未列入的 inline script 不會執行。
- **Consequences**：CSP 在沒有 CDN 的 fork 上也生效，部署不需要同步 CDN 設定。meta 版 CSP 沒有 Report-Only 模式，政策錯誤會在部署後直接擋住功能，所以靠 e2e 在合併前發現。CDN 若往 HTML 插入其他網域的 script（例如 Cloudflare Web Analytics 的自動注入）會被擋下，Rocket Loader 必須關閉。
- **Rejected**：build 產生逐頁 CSP 標頭交給 CDN 套用。`out/cdn-headers.json` 只列快取標頭與上述固定標頭。

### FE-019：顯示 GitHub 釘選專案

- **Status**：Confirmed（使用者 2026-10-28 指定）
- **Context**：首頁只有文章列表，看不到作者的開源專案。這個 repo 是公開的，會被 fork，所以帳號名稱不能寫進程式碼。
- **Decision**：
  - 設定 `PINNED_GITHUB_USER`（Actions variable；名稱不以 `GITHUB_` 開頭，因為 GitHub 不允許）後，build 在 `frontend/scripts/fetch-github-pinned.ts` 以 GitHub GraphQL API 取得該帳號最多 6 個釘選的 repo，寫入 `.generated/github-pinned.json`，除文章頁外的每一頁都顯示。沒設定時什麼都不做，頁面不變。每個專案是一張卡片，整張可點，有主要語言的色點（GraphQL 的 `primaryLanguage.color`，只接受 `#rrggbb`）、前 5 個語言的比例條（其餘語言是灰色）與最後一次 push 的日期；滑鼠停在卡片上會顯示完整描述。
  - 在 build 時取得，不在訪客的瀏覽器取得。GraphQL API 一定要 token，token 不能放進前端；build 時取得也讓 CSP 的 `connect-src` 維持 `'self'`，訪客不會對第三方發出請求。`deploy.yml` 傳入 `github.token`。
  - 顯示釘選專案，不顯示最近的 PR。這個 repo 自己的 PR 會觸發部署，「最近的 PR」永遠是網站本身。
  - 帳號格式不合法是設定錯誤，build 直接失敗。網路、HTTP 或回應格式錯誤、缺少 token 時，build 印出 `::warning::` 並省略這個區塊，不讓 GitHub API 的暫時問題擋住內容發布。每次 build 先刪除舊檔，所以不會部署過期的結果。
  - 文章頁不顯示，因為左側空白處是目錄；用 CSS `main:has(> article)` 隱藏，不用 JS。其他頁面在寬螢幕（至少 1240px）時放在主內容左側的空白處，與文章頁的目錄同一個位置；較窄時接在頁面內容下方、頁尾之上。
- **Consequences**：釘選專案只在部署時更新。在 GitHub 上改釘選後要等下一次部署才會反映。

### FE-020：搜尋結果顯示內文片段，並標出關鍵字

- **Status**：Confirmed（使用者 2026-10-28 指定）
- **Context**：搜尋結果只有標題與 metadata 時，看不出為什麼命中。片段要能讀，搜尋文字就要保留原文的大小寫與標點。
- **Decision**：
  - `/search/` 每筆結果在 metadata 下方顯示一段內文片段，所有關鍵字以 `<mark>` 標出。片段約 120 個 UTF-16 單位，從第一個命中前約 30 個單位開始，被截斷的那一側加 `…`，不會切在代理對中間。沒有任何關鍵字落在內文（只命中標題或 Topic／Tag）時，片段是內文開頭（內文以摘要開頭）。最多顯示三行。
  - 標題在 `/search/` 與 header 下拉選單都標出關鍵字；下拉選單只標標題，不顯示片段，因為它要保持精簡，手機上尤其如此。
  - 搜尋文字在全形標點與空白處切成片語、每個片語只留一次，保留片語後面的分隔符號與原文的大小寫（空白連續出現時合成一個空格），讀起來像原文刪掉重複的部分。關鍵字可以跨過標點命中。
  - `search-metadata.json` 與年份 chunk 的 `version` 是 2。文件欄位是 `text`（原文大小寫），瀏覽器端再轉小寫比對。metadata 的 `text` 仍是前 160 個單位，是 chunk 文字的前綴。`version` 不是 2 的 metadata 會被拒絕並要求重新載入頁面。
  - 片語位置在小寫文字中尋找；小寫後長度與原文相同時對應回原文，否則（例如 `İ` 變成兩個單位）片段直接取自小寫文字。片段只為畫面上的結果計算。
- **Consequences**：索引比只存小寫、不留標點的文字大。在 26 篇中文文章上測量：原始大小多約 8%、gzip 後約 12.5%；仍比完全不去重小約 10%（gzip）。metadata 只含前 160 個單位時小寫的結果可能與完整文字不同（結尾的希臘字母 Σ 會變成 ς），所以這種字尾的比對要等該年份的內文載入後才出現。

### FE-021：CI 的無障礙與效能門檻

- **Status**：Confirmed（使用者 2026-10-28 指定）
- **Context**：無障礙與效能退步只有人工看才會發現。
- **Decision**：
  - `frontend/quality-budget.json` 是唯一來源：要檢查的頁面（首頁、文章、文章列表、搜尋、關於、標籤）、每頁的 HTML＋JS＋CSS 位元組預算（原始與 gzip）、每頁的圖片總量、搜尋索引的大小，以及 Lighthouse 的次數與各類別最低分。頁面可用 `minScores` 覆寫最低分。
  - `e2e/a11y.spec.ts` 用 `@axe-core/playwright`（固定版本）對每頁以 WCAG 2 A/AA 規則檢查，淺色與深色主題各跑手機（390px）與電腦（1280px）寬度，違規數必須為 0，沒有停用任何規則。主題以 localStorage 的 `theme` 設定。
  - 深色模式的底色是帶一點藍綠的深灰，分三層：頁面（`--bg`）、卡片、選單、輸入框與按鈕（`--surface`）、程式碼與強調的卡片（`--code-bg`），越上層越亮，因為深色背景上幾乎看不出陰影。淺色模式的 `--surface` 與頁面同為白色。文字在每一層上至少 4.5:1，由 `src/app/accent.test.ts` 檢查。
  - 按鈕只有一套：`.button`（次要，外框）、`.button-primary`（頁面的主要動作，填滿）、`.icon-button`（只有圖示，40px；放在 36px 高的列裡時縮小，`.icon-button-plain` 去掉外框）。選單選項、分頁數字與程式碼的「展開全部」是清單或區塊的一部分，不套用。
  - 圖示集中在 `src/components/site-icon.tsx`（24×24、2px 圓角線條、沿用文字顏色），用 `<Icon name="…" />` 內嵌成 SVG，不用 ☰、✕、→ 這類文字符號，因為各系統的字型畫法不同。其他網站的標誌在 `brand-icons.ts`。Markdown 裡外部連結的 ↗ 與「+N」是文字，維持原樣。
  - `npm run dev` 時 `/styleguide/` 並排列出主要元件的淺色與深色樣子，可切換手機與桌面寬度。檔名是 `page.dev.tsx`，`next.config.ts` 只在開發時把它當成頁面，正式網站沒有這一頁。
  - 鍵盤焦點外框全站只有一種：`styles/base.css` 的 `:focus-visible`（強調色、2px、外移 2px）；外框會被裁切或蓋到文字的元件改為內移。`e2e/site.spec.ts` 逐一按 Tab 檢查外框樣式與是否被裁切。
  - 觸控螢幕（`pointer: coarse`）上，分享按鈕、目錄、分頁、分類與標籤 chip 的可點範圍至少 44×44px，由 e2e 檢查；滑鼠操作時維持較緊湊的尺寸。
  - `scripts/check-budget.ts` 讀 `out/`，加總每頁 HTML 與它引用的 JS、CSS 的位元組，超過預算就失敗並印出表格。圖片每張只算一個檔案：有 `srcset` 時算其中最大的（瀏覽器優先選的 AVIF），否則算 `src`；延遲載入的也算。搜尋索引是 `search-metadata.json` 加所有年份 chunk。這些都用範例內容量，所以擋的是程式造成的變大，不會因為作者放了大圖或文章變多而擋下發布。頁面預算是 2026-10-28 實測值加約 15%（進位到 KB），圖片與搜尋索引是 2026-12-23 實測值加約 15%。首頁的 JavaScript 超過 95% 是 React 與 Next.js，網站自己的部分只有頁首搜尋、導覽、色彩模式、換頁時的捲動位置與 404 的最新文章。首頁不需要的留言、分享、複製與目錄不在首頁 HTML 引用的程式裡，由瀏覽器測試檢查；首頁載入後，Next.js 會為連到文章的連結預先下載它們。
  - `scripts/lighthouse.ts` 啟動 `serve-out.sh`，用 Playwright 的 Chromium 對每頁以 Lighthouse 預設的手機設定跑 3 次，取各類別中位數，低於最低分就失敗；中位數那次的 HTML／JSON 報告寫到 `frontend/lighthouse-reports/`，CI 以 artifact 上傳。accessibility、best-practices、seo 要求 100，performance 要求 85。
  - 兩者在 `ci.yml` 中接在第一次 build（範例資料）之後，空 Snapshot 重建之前。
  - 為了通過 axe，程式碼高亮用 `github-light-high-contrast`／`github-dark-default`：`github-light` 的關鍵字、字串、參數顏色與 `github-dark` 的註解顏色在 `--code-bg` 上低於 4.5:1。`src/content/code-contrast.test.ts` 檢查各語言範例的所有 token 顏色。CMS 預覽（`cms/src/markdown/preview.ts`）用同一組主題。
  - Lighthouse 僅在前端程式（單元測試除外）、靜態資產、範例內容、build script、相依套件、Next／TypeScript 設定、品質預算、Node 版本或 CI／部署 workflow 異動時執行。只有文件、後端、CMS 或測試的 PR 與 `cms-v*` tag 略過此步；單元測試、型別、build、axe 與大小預算照常。無法判斷差異時保守執行。Actions 的 CI 可手動執行並勾選 `run_lighthouse`，不會觸發部署。
- **Consequences**：
  - 搜尋頁刻意 `noindex`，Lighthouse 的 `is-crawlable` 必然失敗，所以該頁 seo 最低分是 60。
  - 文章頁的 LCP 是內文圖片，performance 較低（本機 80 至 85），最低分 70。
  - 搜尋頁的結果要等 JS 載入、再下載搜尋資料後才在瀏覽器端渲染，LCP 是結果摘要，約 4.4 秒。2026-11 起 runner 上 performance 在 84 至 86 間擺盪，在 85 的門檻上隨機失敗並曾讓一次部署被跳過；預先載入搜尋資料無改善。2026-12-21 使用者決定該頁 performance 最低分改為 80。
  - Lighthouse 執行時封鎖 `giscus.app`：它是第三方、需要網路，結果不屬於本站，且在沙箱中會造成 console 錯誤。
  - 分數在 GitHub runner 上會有雜訊，所以 performance 的門檻低於本機量測值約 10 到 15 分。

### FE-022：沒有封面的文章，build 依標題畫分享圖

- **Status**：Confirmed（使用者 2026-10-28 指定）
- **Context**：沒有圖片的文章若都分享同一張 `og-default.png`（FE-017），貼到社群或聊天軟體時彼此看不出差別。
- **Decision**：
  - `npm run build`／`dev` 在 `copy-snapshot-images.ts` 之後執行 `scripts/generate-share-images.ts`，替每篇已發布、沒有封面也沒有上傳圖片的文章（`coverOf()` 為空）畫一張 1200×630 的 PNG，寫到 `public/og/<docId>.png`。檔名用 `docId`，換 slug 不會讓舊的分享連結失效。每次先刪除整個 `public/og` 再重畫，所以重跑結果相同；輸出與 `public/thumbs` 一樣不 commit。
  - 圖的內容是 SVG 字串（`content/share-image.ts` 的 `shareImageSvg()`，純函式，輸入標題、網站名稱、主題與日期），再由 sharp 轉成 PNG，不新增 satori 等依賴。配色取自網站的深色主題，左上角是 `public/icon.svg` 的 R 圖示與 `profile.json` 的網站名稱，標題用大字置中，左下角是主題與發布日期（`Asia/Taipei`）。
  - sharp 沒有排版引擎，所以標題自己斷行：全形字佔 1 em、半形約 0.55 em；中文逐字斷，英文在空格斷，過長的單字逐字元斷；`，。、！？）」』` 等不放在行首、`（「『` 不放在行尾；最多 3 行，字級從 88、72、60 px 取放得下的最大者，仍放不下時最後一行以「…」結尾。字元以 XML 跳脫。
  - 字型是 sharp 內的 librsvg 透過 fontconfig 找的系統字型，`font-family` 依序為 Noto Sans CJK TC、Noto Sans TC、PingFang TC、Microsoft JhengHei、sans-serif，所以 Mac 本機也能 build。只要有標題、網站名稱或主題含中日韓字元，腳本就用 `fc-list :lang=zh-tw` 檢查，沒有任何中文字型就讓 build 失敗，而不是輸出方框；沒有 `fc-list` 時只警告。`ci.yml` 的 frontend job 與 `deploy.yml` 的 build job 在 build 前以 `.github/actions/site-setup` 安裝 Ubuntu 的 `fonts-noto-cjk`，套件檔放在 Actions cache。
  - 文章頁的 `og:image`、`twitter:image` 與 JSON-LD `BlogPosting.image` 都由 `shareImageOf()` 決定：有封面或上傳圖片用該圖，否則 `/og/<docId>.png`，三處一致；因為規則是確定的，不另存清單。畫出來的圖輸出 `og:image:width`／`height`（1200、630）與 `og:image:alt`。`twitter:card` 一律 `summary_large_image`。RSS 沒有圖片欄位，不變。首頁、列表等非文章頁、導向頁與封存頁維持 `og-default.png` 或不輸出。
  - 以 4 個並行的 worker 畫圖。本機（4 核心）範例資料 2 張約 0.1 秒；1000 篇（壓力測試資料）約 24 秒、31 MB。PNG 用調色盤與低壓縮等級，因為最高壓縮要 2.3 倍時間，只省 2% 的檔案大小。
- **Consequences**：build 多了一個耗時隨文章數線性成長的步驟，以及對系統中文字型的依賴；fork 的人在本機 build 含中文標題的內容時需要先裝中文字型。圖的外觀改在 `share-image.ts`，不需要動 CMS。分享平台會快取圖片，標題改了以後平台上的預覽要等它重抓。

### FE-023：文章的註腳、提示框與 Mermaid 圖表

- **Status**：Confirmed（使用者 2026-10-28 指定）
- **Context**：文章需要註腳、提示框與流程圖。FE-013 不允許原始 HTML，所以照它的做法為每一種需求加專用語法，由 renderer 產生固定的 HTML。
- **Decision**：
  - 語法與 GitHub 相同：註腳 `文字[^1]` 與 `[^1]: 內容`，提示框是第一行為 `[!NOTE]`、`[!TIP]`、`[!IMPORTANT]`、`[!WARNING]`、`[!CAUTION]` 的引言，圖表是語言為 `mermaid` 的程式碼區塊。實作在 `frontend/src/content/article-syntax.ts`，CMS 用逐字複本 `cms/src/markdown/article-syntax.ts`，由測試確認兩者相同。
  - 註腳是自己寫的 marked extension，不用 `marked-footnote`：它把註腳標籤原樣寫進 `aria-label`，標籤含 `"` 時會插入屬性。註腳依第一次引用的順序編號，放在文末的「註腳」區塊，有回到內文的連結；沒有被引用的註腳不顯示，沒有對應註腳的 `[^x]` 保持原文。id 是 `fn_1`、`fnref_1`，`headings.ts` 的 slug 不會產生 `_`，所以不會與標題衝突。註腳內容與內文走同一套網址與跳脫規則。
  - 視窗寬 1240px 以上時，註腳移到內文右側、引用處旁邊（`sidenotes.tsx`），靠得太近的往下排，遇到寬圖就排到圖的下方。HTML 仍是文末的同一份清單，不重複輸出，所以較窄的視窗、列印、RSS 與沒有 JavaScript 時照舊在文末，螢幕閱讀器的順序也不變。
  - 寬圖：圖片標題寫 `wide`（`![說明](images/… "wide")`）且單獨成段、有替代文字時，圖片可以超出內文寬度，最寬 940px，也不超過原圖寬度。視窗寬 1240px 以上時左側是目錄，只向右超出；較窄時向兩側超出；手機上和一般圖片一樣。`wide` 不會顯示成標題。用標題而不加新語法，因為所有讀 Markdown 的程式（後端、搜尋、RSS）本來就認得標題。CMS 預覽維持內文寬度。
  - 提示框的種類、中文標題（注意、提示、重要、警告、小心）與 Octicons 圖示集中在一張表；顏色是 `styles/tokens.css` 的 `--callout-*`，兩種主題都至少 4.5:1。不認得的 `[!FOO]` 維持一般引言。
  - 一般引言是強調色的粗線加上次要文字色，沒有底色，和提示框分開；巢狀引言的線用邊框色。提示框裡的引言用該提示框的顏色。不用斜體，中文字型沒有斜體。
  - 列表的符號與編號用強調色（提示框裡用該提示框的顏色）；待辦清單的方框取代圓點。
  - 程式碼區塊的語言後面可以加 `title="檔名"`、`{2,4-6}`（標示這幾行）與 `showLineNumbers`（顯示行號），順序不拘。`diff` 區塊的新增與刪除行有底色，`+++` 與 `---` 檔名行沒有。行號由 CSS 產生，複製時不會帶到。不認得的語言也能用這些設定。底色與所有程式碼文字顏色至少 4.5:1，由 `code-contrast.test.ts` 確認。
  - 超過 30 行的程式碼先放在 32rem 高、可以捲動的框裡，按「展開全部」才顯示完整；瀏覽器的頁內搜尋與文字片段連結也找得到框裡的行。沒有 JavaScript 時直接顯示完整。
  - `<kbd>Ctrl</kbd>` 顯示成按鍵。這是唯一允許的 HTML 標籤，裡面只能是純文字；其他寫法照 FE-013 顯示成文字。
  - 點圖片或 Mermaid 圖表會放大。圖表至少以原尺寸顯示，小螢幕可在放大畫面裡捲動。
  - 列印時只留文章：固定用淺色，不印導覽、目錄、分享、留言與頁尾，程式碼全部印出並換行，外部連結後面印出網址。
  - Mermaid 在 build 時算繪。`scripts/render-diagrams.ts` 在 `next build` 之前找出 Snapshot 中所有圖表，用 Playwright 的 headless Chromium 載入 Mermaid（`securityLevel: 'strict'`、`htmlLabels: false`），每張圖產生淺色與深色兩份 SVG，以原始碼雜湊為鍵寫入 `.generated/diagrams.json`。SVG 含 script、事件屬性、`foreignObject` 或外部連結時建置失敗。頁面同時輸出兩份 SVG，CSS 依主題顯示一份，切換方式與 Shiki 相同。圖表的無障礙名稱是 `%% title:` 那一行，沒有時是「圖表」。
  - 語法錯誤讓建置失敗，訊息有文章檔名、標題與 Mermaid 的錯誤。圖表沒有算繪結果時（沒有先執行這個 script）也失敗，不會改成顯示程式碼。
  - CMS 預覽在草稿含圖表時才動態載入 Mermaid，停止輸入 0.4 秒後在瀏覽器算繪；語法錯誤顯示在預覽中。
  - `ci.yml` 在第一次 build 前安裝 Chromium。`deploy.yml` 先用同一個 parser 檢查內容有沒有圖表，有才安裝，沒有圖表的內容發布不多花時間。
- **Consequences**：公開網站不載入任何 Mermaid 程式，CSP 不變。有圖表的 build 多約 4 秒（啟動 Chromium 與載入 Mermaid），之後每張圖約 0.2 秒；沒有圖表時約 0.2 秒。SVG 文字寬度是 build 機器的字型量出來的，讀者的字型較寬時文字可能略超出方框。網址檢查（`url-policy.ts` 與後端的複本）不認得註腳，`[^1]: see:this` 這種整段像網址的註腳會被當成連結定義擋下。

### FE-024：文章嵌入 GitHub 上的程式碼

- **Status**：Accepted (delegated)（#148 B99）
- **Context**：文章要引用 repo 裡的程式碼時，複製貼上容易抄錯，也看不出是哪個版本。GitHub gist 的嵌入方式要在讀者的瀏覽器載入第三方 script，CSP 不允許（FE-018）。
- **Decision**：
  - 語法和 GitHub 留言相同：把檔案的 permalink（網址含 40 碼 commit 與 `#L10-L20` 這樣的行號，GitHub 的「Copy permalink」）單獨放一段。網站顯示那幾行程式碼、檔名，以及 repo 連結與行號。
  - 只認 commit 網址，不認分支網址，所以程式碼不會在作者不知情時改變。沒有行號、寫在句子裡、或有自己連結文字的網址，照一般連結顯示。
  - `scripts/fetch-code-snippets.ts` 在 `next build` 之前從 `raw.githubusercontent.com` 抓取，寫入 `.generated/code-snippets.json`，拿掉各行共同的縮排。讀者的瀏覽器不會向 GitHub 發出請求。不帶 token，所以只支援公開的 repo。
  - 抓不到（網路問題、檔案不存在、行號超出檔案）時，build 印出 `::warning::`，那一段維持連結，不擋住內容發布。
  - 文章（含提示框與註腳）與關於頁的文字都可以用。CMS 預覽不抓程式碼，在連結下方說明網站會顯示。
  - 不支援 gist：repo 的 permalink 已經能達到同樣目的，少一種格式要維護。
- **Consequences**：有嵌入的內容，每次 build 都重新抓取。嵌入的程式碼不在內容 repo 裡，來源 repo 刪除後，下次 build 起只剩連結；搜尋也找不到嵌入的程式碼。
