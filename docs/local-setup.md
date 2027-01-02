# 本機執行教學：CMS、資料庫與備份還原

這份教學帶你在自己的電腦上把 CMS 跑起來，並說明怎麼備份資料、怎麼在新環境還原。

## 0. 整體架構

| 元件 | 在哪裡執行 | 用途 |
|---|---|---|
| PostgreSQL 16 | Docker 容器 | 存放文章、草稿、版本、快照、圖片、發布紀錄與管理員密碼 |
| FastAPI 後端 + CMS 介面 | 你的電腦（透過 `uv`） | 在 http://127.0.0.1:8000/admin/ 編輯文章 |
| 你的 private 內容 repo（例如 `personal-blog-content`） | GitHub | 「更新網站」時 CMS 透過 GitHub API 寫入 Snapshot，不需要本機 clone |
| 公開網站 | GitHub Actions + GitHub Pages | 讀者看到的網站，不依賴你的電腦 |

只有資料庫用 Docker。後端直接在你的電腦上執行，這樣改程式後重新啟動最快。

> **Windows 使用者**：下面的指令與 `scripts/*.sh` 都是 bash。請在 WSL 2（建議）或 Git Bash 中執行。

## 1. 安裝工具（只需做一次）

### 1.1 Docker

- **macOS**：安裝 [Docker Desktop](https://www.docker.com/products/docker-desktop/)（或 `brew install --cask docker`），安裝後打開 Docker Desktop，等狀態列顯示 Docker 正在執行。
- **Windows**：安裝 Docker Desktop，並在設定中啟用 WSL 2 backend。
- **Linux**：安裝 Docker Engine 與 Compose plugin（依你的發行版照 [官方說明](https://docs.docker.com/engine/install/)），並把自己加入 `docker` 群組：`sudo usermod -aG docker $USER`，重新登入後生效。

確認：

```sh
docker --version
docker compose version
docker run --rm hello-world
```

### 1.2 uv（Python 套件與版本管理）

```sh
curl -LsSf https://astral.sh/uv/install.sh | sh
uv --version
```

不需要另外裝 Python：`uv sync` 會自動下載符合 `requires-python`（3.12 以上）的版本。

### 1.3 Node.js 22

建議用 [nvm](https://github.com/nvm-sh/nvm)：

```sh
nvm install 22
node --version   # v22.x
```

### 1.4 Git

`git --version` 能執行即可，用來 clone 程式 repo。

## 2. 取得程式碼

```sh
git clone https://github.com/<你的帳號>/personal-blog.git   # 你的 fork；只想試用可直接 clone 原 repo
cd personal-blog
```

以下指令除非特別註明，都在 `backend/` 目錄執行：

```sh
cd backend
```

## 3. 用 Docker 建立資料庫

```sh
docker compose up -d --wait
docker compose ps
```

`--wait` 會等到資料庫健康檢查通過才結束；`docker compose ps` 的 STATUS 應顯示 `healthy`。

說明：

- 資料存在名為 `pgdata` 的 Docker volume 裡。停止或重開容器、重開電腦，資料都還在。
- 資料庫只開放給本機（`127.0.0.1:5432`），帳號密碼 `blog` / `blog` 只在你的電腦上有效。
- `restart: unless-stopped`：Docker 啟動時資料庫會自動啟動，除非你手動停止它。

> ⚠️ **不要執行 `docker compose down -v`**。`-v` 會刪除 `pgdata` volume，也就是刪除所有資料。只想停止時用 `docker compose stop`。

## 4. 設定 `.env`

```sh
cp .env.example .env
```

用編輯器打開 `backend/.env`：

| 變數 | 填什麼 | 何時需要 |
|---|---|---|
| `CMS_ENV` | 保持 `local` | 一定要（留空也是 `local`） |
| `CONTENT_REPO` | 內容 repo 的 `owner/name`，例如 `you/personal-blog-content`（見第 8 節） | 使用「更新網站」時 |
| `DEPLOY_REPO` | 你的 fork，例如 `you/personal-blog` | 使用「更新網站」時 |
| `CMS_GITHUB_TOKEN` | [`fork-and-deploy.md`](./fork-and-deploy.md) 第 4 步建立的本機 token | 使用「更新網站」時 |

其他設定在本機都有預設值，不用填：`DATABASE_URL`（Docker 的資料庫）、`ALLOWED_HOSTS`（`127.0.0.1,localhost`）、`COOKIE_SECURE`（關）、`ENABLE_DOCS`（開，`/docs` 可看 API 文件）。設定有錯或缺少時，CMS 不會啟動，並在終端機說明是哪一項。

`.env` 已被 `.gitignore` 排除，**不要 commit 它**。

## 5. 安裝後端套件並建立資料表

```sh
uv sync
uv run --env-file .env alembic upgrade head
```

最後應依序看到 `Running upgrade -> 0001` 到最新的 migration（`backend/migrations/versions/` 裡編號最大的檔案）。之後每次拉新程式碼，都再跑一次 `alembic upgrade head`，已套用的 migration 會自動略過。

## 6. 設定管理員密碼

```sh
uv run --env-file .env python -m blog.auth
```

輸入兩次密碼（至少 12 個字元）。忘記密碼時再執行一次即可，所有已登入的瀏覽器會被登出。

## 7. 建置 CMS 介面並啟動

```sh
(cd ../cms && npm ci && npm run build)
uv run --env-file .env uvicorn blog.api:app --host 127.0.0.1 --port 8000
```

打開 http://127.0.0.1:8000/admin/ ，用剛才的密碼登入。API 文件在 http://127.0.0.1:8000/docs 。

`--host 127.0.0.1` 讓 CMS 只接受本機連線，**不要改成 `0.0.0.0`**。

## 8. 讓「更新網站」可以用

「更新網站」需要你自己的內容 repo、GitHub Pages 與兩個 token。步驟見 [`fork-and-deploy.md`](./fork-and-deploy.md) 第 2 到 5 步，完成後在 `backend/.env` 填好 `CONTENT_REPO`、`DEPLOY_REPO`、`CMS_GITHUB_TOKEN` 並重新啟動後端。

## 9. 日常啟動與關閉

啟動（每次開 CMS 都用這個）：

```sh
cd personal-blog/backend
scripts/start.sh
```

`start.sh` 依序：

1. 如果已經有一個 CMS 在 8000 埠執行（例如另一個終端機視窗忘了關），先停掉它，讓新的程式碼與設定生效。8000 埠被其他程式佔用時，顯示是哪個程式並停止啟動。這一步需要 `lsof`（macOS 內建）；沒有 `lsof` 時略過。
2. `docker compose up -d --wait` 啟動資料庫並等到可連線。
3. **自動備份一次**到 `backend/backups/`（見第 10 節）。備份失敗時會顯示警告，但 CMS 仍會啟動；請先處理警告再開始編輯。如果這時還有新的 migration 沒執行，就停止啟動，因為沒有備份就無法復原 migration 出的問題。
4. `alembic upgrade head`：有新的 migration 才會執行。備份在 migration 之前，所以 migration 出問題時可以用備份還原。
5. `python -m blog.maintenance`：執行到期的清理（見下方）。
6. 原 repo 有比 `backend/pyproject.toml` 新的 release 時，顯示一行提醒。只提醒、不改程式碼；離線時略過，最多等 3 秒。設定與停用方式見 README 的「跟上原 repo 的更新」。
7. 在背景啟動 CMS，等它可以連線後就結束，終端機可以繼續用：http://127.0.0.1:8000/admin/ 。輸出寫到 `backend/logs/cms.log`，上一次啟動的保留為 `cms.log.1`。30 秒內沒有回應時，顯示 log 的最後 20 行並停止。

想直接在終端機看輸出時，改用 `scripts/start.sh --log`。CMS 會在前景執行，和以前一樣用 `Ctrl+C` 關閉。背景執行時要看輸出，執行 `tail -f logs/cms.log`。

關閉：執行 `scripts/stop.sh`（前景執行時按 `Ctrl+C`）；要連資料庫一起停，再執行 `docker compose stop`。

拉了新程式碼之後，先更新套件與 CMS，再用 `start.sh` 啟動：

```sh
uv sync
(cd ../cms && npm ci && npm run build)
scripts/start.sh
```

`start.sh` 每次啟動時會執行到期的清理：待刪除滿 30 天的文章、已上線後不再需要的舊版本、7 天沒有引用的圖片。直接用 `uvicorn` 啟動時不會執行，可以手動跑 `uv run --env-file .env python -m blog.maintenance`。同一時間只會有一個清理在執行，另一個會直接跳過。

## 10. 備份

### 10.1 自動備份，也可以手動備份

用 `scripts/start.sh` 啟動時會自動備份一次。CMS 開著的期間，每 24 小時再自動備份一次（從啟動時算起；電腦睡眠的時間也算在內，醒來後 10 分鐘內補上）。間隔可以在 `.env` 用 `BACKUP_EVERY_HOURS` 調整，設 `0` 關閉。排程備份失敗時，`backend/logs/cms.log` 會有 `scheduled backup failed`，之後每 10 分鐘重試。

想在其他時候備份（例如大量修改之前），手動執行：

```sh
cd personal-blog/backend
scripts/backup.sh
```

每次備份會在 `backend/backups/` 產生兩個檔案。沒有設定時備份不會自動刪除；在 `.env` 設 `BACKUP_KEEP=30` 這類數字，每次備份後就只保留資料夾中最新的幾份（啟動、排程與手動的備份一起算，S3 目標改用 bucket 的保存規則）。想存到別的地方，在 `.env` 設 `BACKUP_TARGET`（`start.sh` 與手動執行都會讀）（另一個資料夾，例如同步到雲端硬碟的資料夾，或 `s3://bucket/prefix`，後者需要 aws CLI），或執行時加 `--out <位置>`：

- `blog-<UTC 時間>.dump`：整個資料庫（PostgreSQL custom format）
- `blog-<UTC 時間>.dump.sha256`：檢查碼，還原時用來確認檔案沒有損壞

腳本寫完後會用 `pg_restore --list` 讀一次備份，讀不了就失敗，不會留下壞掉的檔案。

### 10.2 備份包含什麼

| 包含 | 不包含 |
|---|---|
| 所有文章、Working Draft、Published Version、草稿快照 | `backend/.env`（含 token，請另外安全保存，例如密碼管理器） |
| 所有圖片（存在資料庫裡） | 內容 repo（已在 GitHub 上） |
| Topic、Tag、文章狀態、退役的 docId | 程式碼（在 GitHub 上） |
| 發布紀錄、管理員密碼雜湊、登入 session | |

### 10.3 存放

- `backend/backups/` 已被 `.gitignore` 排除，**不會進 git**。
- **請定期把 `backend/backups/` 裡的檔案複製到雲端硬碟**。只放在同一台電腦上無法防止硬碟損壞或遺失。`.dump` 與 `.sha256` 要一起複製。
- 沒設 `BACKUP_KEEP` 時舊備份不會自動刪除。確認已存到雲端後，可以手動刪除本機較舊的檔案。
- （選用）CMS 關著的時候沒有排程備份。資料只在 CMS 開著時改變，所以通常不需要；若仍想在 CMS 關著時每天備份，可以用 cron（`crontab -e` 加入一行，路徑改成你的）：

  ```cron
  0 3 * * * cd /Users/<你>/personal-blog/backend && PATH=$HOME/.local/bin:/usr/local/bin:/opt/homebrew/bin:$PATH ./scripts/backup.sh >> backups/backup.log 2>&1
  ```

  cron 的 PATH 很短，所以要把 `docker` 和 `uv` 所在的目錄加進去（`which docker uv` 可查）。macOS 上 cron 寫入雲端硬碟同步的資料夾時，可能要在「系統設定 → 隱私權與安全性 → 完整取用磁碟」加入 `/usr/sbin/cron`。

## 11. 還原

> ⚠️ 還原會**取代整個資料庫**，備份之後寫入的所有資料都會消失。腳本會先自動備份目前的資料，還原錯了可以再用那份還原回來。

```sh
cd personal-blog/backend
scripts/restore.sh backups/blog-20261020T120000Z.dump
```

備份在 S3 時，直接給 `s3://` 位址，腳本會先下載。

腳本會：

1. 用 `.sha256` 檢查備份檔沒有損壞（不符就停止）。
2. 要求你輸入 `restore` 確認。
3. 停掉這台電腦上執行中的 CMS，並用 `backup.sh` 先備份目前的資料。這份備份放在 `BACKUP_TARGET`，沒設定時放在要還原的備份檔旁邊；這一次不套用 `BACKUP_KEEP`，不會刪到正要還原的檔案。
4. 清空資料庫並還原備份。這一步在同一個交易內完成，中途失敗時資料庫維持原狀。
5. 執行 `alembic upgrade head`（連到 `.env` 的 `DATABASE_URL`），所以舊程式版本的備份也能還原到新版程式。
6. 登出所有裝置，並把備份當時還在排隊或執行中的「更新網站」標為失敗，不會自己發布。
7. 讓網站跟著資料庫：下一次按「更新網站」，網站會變回備份當時的內容，備份之後才發布的文章會從網站上消失。這一步要連到 GitHub；連不到時腳本會提示，之後再執行 `uv run --env-file .env python -m blog.content_repository after-restore` 即可。

還原後重新啟動後端（`scripts/start.sh`），用備份當時的密碼登入。

### 更新後要退回舊版

更新後的 CMS 有問題，想先回到舊版時：

1. `scripts/stop.sh` 停止 CMS。
2. `git switch --detach <舊版的 tag 或 commit>`，再執行 `uv sync` 與 `(cd ../cms && npm ci && npm run build)`。
3. 新版有新增 migration 時（`git diff --name-only <舊版> <新版> -- migrations/versions` 有輸出），用**舊版的程式**還原 `start.sh` 在更新前自動做的備份。順序不能反過來：舊程式不認得新的 schema 版本，會顯示 `Can't locate revision`。更新之後寫的內容不在這份備份裡。
4. `scripts/start.sh`。

`start.sh` 執行 migration 失敗時，資料庫維持原狀，不需要還原，做第 2 步和第 4 步就好。不要用 `alembic downgrade`：它會刪掉新欄位裡的資料，而且沒有測試過。

## 12. 搬到新電腦

1. 在新電腦完成第 1 到第 4 節（安裝工具、clone、`docker compose up -d --wait`、建立 `.env`）。把舊電腦的 `.env` 內容（token 等）搬過來。
2. `uv sync`
3. 把備份檔與 `.sha256` 複製到新電腦的 `backend/backups/`，執行：

   ```sh
   scripts/restore.sh backups/<檔名>.dump
   ```

4. 第 7 節建置 CMS 並啟動。

不需要再跑第 5、6 節：還原會建立資料表並帶回管理員密碼。

### 同一時間只用一個 CMS

每個 CMS 有自己的資料庫，卻寫入同一個內容 repo。兩邊同時使用時，草稿與版本會分歧。換電腦或在本機與雲端之間切換時：

1. 在原本的 CMS 備份（第 10 節）。
2. 把備份還原到新的 CMS（上面的步驟，雲端見第 13 節）。
3. 停用原本的 CMS，之後只用新的。

切回來時反向進行。「更新網站」會先檢查內容 repo：如果最新的 commit 不是這個 CMS 上一次發布的，就拒絕發布，並顯示「another CMS may be in use」。`restore.sh` 還原後會記下內容 repo 當下的 HEAD（第 11 節第 7 步），所以剛還原的 CMS 不會被擋，下一次發布以資料庫為準。

## 13. 搬到雲端

雲端 CMS 有兩種做法，都用容器部署，主機排程備份與清理：

- [`cloud-ec2.md`](cloud-ec2.md)：AWS EC2，經 Cloudflare Tunnel 與 Cloudflare Access 登入。
- [`cloud-tailscale.md`](cloud-tailscale.md)：任何 Linux 主機，經 Tailscale 連線，用 CMS 的密碼登入。

兩者共用的部署、還原與驗證見 [`cms-deployment.md`](cms-deployment.md)。搬移資料時，照上面「同一時間只用一個 CMS」停用本機 CMS 並備份，再在主機上用 `backend/scripts/cloud-restore.sh` 還原（[`cms-deployment.md`](cms-deployment.md) 第 5 節）。

repo 根目錄的 `Dockerfile` 會把後端與建置好的 CMS 包成一個映像檔。手動執行容器的方式寫在檔案開頭。

## 14. 常見問題

| 狀況 | 原因與處理 |
|---|---|
| `docker compose up` 說 port 5432 已被使用 | 你的電腦已經有 PostgreSQL 在跑。把 `compose.yaml` 的 `127.0.0.1:5432:5432` 改成 `127.0.0.1:5433:5432`，並把 `.env` 的 `DATABASE_URL` 改成 `:5433` |
| `Cannot connect to the Docker daemon` | Docker Desktop 沒開，或 Linux 上 docker 服務沒啟動 |
| `/admin/` 回 404 | 還沒執行第 7 節的 `npm run build` |
| 登入一直說密碼錯誤 | 重新執行 `python -m blog.auth` 設定密碼。連續錯 5 次後要等 30 秒，之後每錯一次加倍（最長 15 分鐘）；最後一次計入的嘗試後滿一小時就重新計算。想立刻解除，在資料庫執行 `DELETE FROM sign_in_attempts` |
| 更新網站回「CONTENT_REPO and GitHub credentials … are required」 | `.env` 沒設 `CONTENT_REPO` 或 `CMS_GITHUB_TOKEN`；改完要重啟後端 |
| 發布紀錄顯示「無法啟動部署」 | `.env` 沒設 `CMS_GITHUB_TOKEN` 或 `DEPLOY_REPO`，或 token 權限不足（需要 `DEPLOY_REPO` 的 Actions read/write）。修好後按「重試」 |
| 更新網站回「GitHub API … returned 401／403／404」或「CONTENT_BRANCH must exist …」 | token 失效或沒有內容 repo 的 Contents read/write，或內容 repo 的分支不存在；修好後再按「更新網站」（換了 token 要先重啟後端） |
| 發布紀錄顯示「push 失敗」 | commit 已建立，但沒有寫進內容 repo 的分支，原因列在同一筆紀錄；處理後按「重試」 |
| 更新網站回「another CMS may be in use」 | 內容 repo 有不是這個 CMS 寫入的 commit。若另一個 CMS 還在用，照第 12 節「同一時間只用一個 CMS」切換；若是你手動改了內容 repo，把那個 commit revert 掉，或執行 `uv run --env-file .env python -m blog.content_repository after-restore` 讓下一次發布以資料庫為準 |
| 更新網站回「another release is in progress」 | 另一次「更新網站」或「重試」還在執行，等它結束再按 |
| 文章發錯，要讓網站退回去 | 沒有一鍵回到上一版網站的按鈕。在 CMS 修改文章，或在編輯器的快照面板還原較早的內容後再發布；要整篇下架就封存它。之後按「更新網站」，約 3 分鐘生效 |

## 15. （選用）開發用的 CMS 與後端測試

只想試用 CMS 或改程式，不寫正式的文章時，一個指令就能啟動資料庫、後端和 CMS 介面，不需要安裝 uv 與 Node。在 repo 根目錄執行：

```sh
docker compose -f backend/compose.dev.yaml up --build --wait
docker compose -f backend/compose.dev.yaml exec cms python -m blog.auth   # 設定密碼
```

打開 http://127.0.0.1:8010/admin/ 。它有自己的資料庫，不讀 `.env`，所以碰不到第 3 節的資料，也不能「更新網站」。它不會備份。改了程式要重新執行第一個指令；用完後以 `docker compose -f backend/compose.dev.yaml down -v` 連資料一起刪除。

只看公開網站時不需要 CMS，`frontend/` 用範例內容就能建置，見 [README](../README.md)。

後端測試：

測試會刪除並重建資料表，**請用獨立的測試資料庫**：

```sh
docker compose exec db createdb -U blog blog_test
TEST_DATABASE_URL=postgresql+psycopg://blog:blog@127.0.0.1:5432/blog_test uv run pytest
```

## 16. （選用）Mac 常開，從其他裝置寫作

不搬到雲端，也可以讓 Mac 一直開著，再從手機或其他電腦透過 Tailscale 連到這台 Mac 上的 CMS。網域在 Cloudflare 時，也可以改用第 17 節的 Cloudflare Tunnel，寫作的裝置不用安裝 app。CMS 仍只監聽 `127.0.0.1:8000`，區域網路與網際網路都連不到。只有登入你 Tailscale 帳號、並經過核准的裝置連得到。

這一節的做法還沒有在真的 Mac 上實測過。

### 16.1 讓 Mac 不睡眠

- 系統設定 → 電池（桌上型 Mac 是「能源」）→ 選項，開啟「使用電源轉接器時，螢幕關閉後防止自動進入睡眠」。或在終端機執行 `sudo pmset -c sleep 0`。
- 筆電闔上蓋子仍會睡眠，除非接著外接螢幕與電源。要闔蓋使用時，先確認這個條件。
- 在 Docker Desktop 的 Settings → General 開啟 **Start Docker Desktop when you sign in**。
- 重新開機後，登入 Mac 再執行一次 `scripts/start.sh`。

### 16.2 設定 Tailscale

1. 在 Mac 和要用來寫作的裝置上安裝 Tailscale，登入同一個帳號。
2. 在 Tailscale 管理介面的 Settings → Device management 開啟 **Device approval**，新裝置要你核准才能加入。
3. 在 DNS 頁面開啟 MagicDNS 與 HTTPS Certificates。
4. 在 Mac 執行以下命令，讓 Tailscale 以 HTTPS 轉送到 CMS。`tailscale` 指令不在 PATH 時，改用 `/Applications/Tailscale.app/Contents/MacOS/Tailscale`。

   ```sh
   tailscale serve --bg 8000
   ```

   不要用 `tailscale funnel`，它會把 CMS 公開到網際網路。

`tailscale serve status` 會顯示網址，格式是 `https://<Mac 名稱>.<tailnet>.ts.net`。

### 16.3 設定 `.env`

在 `backend/.env` 加入以下設定，再執行 `scripts/start.sh` 重新啟動。`CMS_ENV` 保持 `local`。

```dotenv
ALLOWED_HOSTS=127.0.0.1,localhost,<Mac 名稱>.<tailnet>.ts.net
CMS_ORIGIN=https://<Mac 名稱>.<tailnet>.ts.net
COOKIE_SECURE=1
```

設定 `CMS_ORIGIN` 後，CMS 只接受來自這個網址的寫入。在 Mac 本機也改用 `https://<Mac 名稱>.<tailnet>.ts.net/admin/`，不要再用 `http://127.0.0.1:8000/admin/`，否則存檔會被拒絕。

### 16.4 排程清理與備份

CMS 一直開著時，`start.sh` 很久才執行一次，到期的清理與啟動時備份也跟著停下。用 `crontab -e` 加入以下兩行，路徑換成自己的。

```cron
0 * * * * cd /Users/<你>/personal-blog/backend && PATH=$HOME/.local/bin:/usr/local/bin:/opt/homebrew/bin:$PATH uv run --env-file .env python -m blog.maintenance >> logs/maintenance.log 2>&1
0 3 * * * cd /Users/<你>/personal-blog/backend && PATH=$HOME/.local/bin:/usr/local/bin:/opt/homebrew/bin:$PATH ./scripts/backup.sh >> backups/backup.log 2>&1
```

備份資料夾同步到雲端硬碟時，就有一份不在這台 Mac 上的備份。

### 16.5 裝置遺失

先在 Tailscale 管理介面的 Machines 頁面移除那台裝置，它立刻無法連到 CMS。再從其他裝置登入 CMS，按「登出所有裝置」。懷疑密碼也外洩時，執行 `uv run --env-file .env python -m blog.auth` 重設密碼。

### 16.6 之後要搬到雲端時

照第 13 節選一種雲端做法。改用 [`cloud-tailscale.md`](cloud-tailscale.md) 時，Tailscale 的裝置核准可以沿用，policy 要加上主機與 CI 的 tag。

## 17. （選用）Mac 常開，經 Cloudflare Tunnel 從外面寫作

和第 16 節一樣讓 Mac 常開，但改用 `https://cms.<網域>` 連線，由 Cloudflare Access 以 GitHub 帳號登入。寫作的裝置只需要瀏覽器。網域要先在 Cloudflare。作者 2027-01-02 起使用這種做法，已在 macOS 14 上實測登入、更新網站、備份與重新開機。

PostgreSQL 留在 Docker，CMS 與 `cloudflared` 直接跑在 macOS，登入 Mac 後由 `launchd` 啟動。

### 17.1 設定 Cloudflare

照 [`cloud-ec2.md`](cloud-ec2.md) 第 2 節建立 Access 應用程式、tunnel 與 zone 設定。Service URL 一樣是 `http://127.0.0.1:8000`。複製 AUD tag 與 tunnel token，不需要 SSM。

同一個 tunnel 同時只在一台機器上執行。兩台都連上時，Cloudflare 會把請求分給兩邊的 CMS，資料會分歧。

### 17.2 設定 `.env`

在 `backend/.env` 加入以下設定。`CMS_ENV` 保持 `local`。

```dotenv
ALLOWED_HOSTS=127.0.0.1,localhost,cms.<網域>
CMS_ORIGIN=https://cms.<網域>
COOKIE_SECURE=1
CLOUDFLARE_ACCESS_TEAM_DOMAIN=<team>.cloudflareaccess.com
CLOUDFLARE_ACCESS_AUD=<AUD tag>
CLOUDFLARE_ACCESS_EMAILS=<你的 email>
```

之後在 Mac 本機也用 `https://cms.<網域>/admin/`。`http://127.0.0.1:8000/admin/` 沒有 Access 的 JWT，會回 403。

### 17.3 安裝 `cloudflared` 並存放 token

從 [cloudflared 的 Releases](https://github.com/cloudflare/cloudflared/releases) 下載 macOS 版（Apple 晶片選 `darwin-arm64`），解壓縮後把執行檔放到 `~/.local/bin/`。Release 說明裡的 SHA256 是解壓縮後執行檔的值，不是 `.tgz` 的。

```sh
mkdir -p ~/Library/Application\ Support/blog-cms && chmod 700 ~/Library/Application\ Support/blog-cms
cd ~/Library/Application\ Support/blog-cms
(umask 077; pbpaste > tunnel-token)   # 先複製 token
```

### 17.4 建立啟動腳本

在同一個資料夾建立兩個檔案，路徑換成自己的，再執行 `chmod 700 *.sh`。`docker` 不在這些目錄時，把 `which docker` 顯示的目錄加進 `PATH`。

`start-cms.sh`：

```sh
#!/bin/bash
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
docker info >/dev/null 2>&1 || open -g -a Docker
for _ in $(seq 150); do docker info >/dev/null 2>&1 && break; sleep 2; done
docker info >/dev/null 2>&1 || { echo "Docker did not start within 5 minutes" >&2; exit 1; }
export BACKUP_KEEP=
exec /Users/<你>/personal-blog/backend/scripts/start.sh --log
```

`BACKUP_KEEP=` 關掉舊備份的清理。macOS 讓 `launchd` 啟動的程式寫入雲端硬碟的資料夾，但不讓它列出內容，所以清理會失敗，備份也跟著被當成失敗。備份資料夾不在雲端硬碟時，可以拿掉這一行。CMS 也可能因此讀不到最近一次備份的時間。

`maintenance.sh`：

```sh
#!/bin/bash
export PATH="$HOME/.local/bin:/usr/bin:/bin"
curl -fsS -m 5 http://127.0.0.1:8000/healthz >/dev/null 2>&1 || exit 0
cd /Users/<你>/personal-blog/backend && exec uv run --no-sync --env-file .env python -m blog.maintenance
```

### 17.5 建立 LaunchAgent

在 repo 的 `backend/` 執行以下指令，會在 `~/Library/LaunchAgents/` 寫入三個 plist 並啟動。`cms` 登入時啟動，`cms-maintenance` 每小時清理一次，`cloudflared` 中斷時會自動重新啟動。

```sh
mkdir -p logs ~/Library/LaunchAgents
python3 - "$PWD/logs" <<'PY'
import plistlib, sys
from pathlib import Path

logs, home = sys.argv[1], Path.home()
app = home / "Library/Application Support/blog-cms"

def agent(name, args, **options):
    log = f"{logs}/{name}.log"
    job = {"Label": f"blog.{name}", "ProgramArguments": [str(a) for a in args], "StandardOutPath": log, "StandardErrorPath": log, **options}
    (home / f"Library/LaunchAgents/blog.{name}.plist").write_bytes(plistlib.dumps(job))

agent("cms", [app / "start-cms.sh"], RunAtLoad=True)
agent("cms-maintenance", [app / "maintenance.sh"], StartCalendarInterval={"Minute": 0})
agent("cloudflared", [home / ".local/bin/cloudflared", "tunnel", "--no-autoupdate", "run", "--token-file", app / "tunnel-token"],
      RunAtLoad=True, KeepAlive=True)
PY
for name in cms cms-maintenance cloudflared; do
  launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/blog.$name.plist
done
```

開啟 `https://cms.<網域>/admin/`，用 GitHub 登入後應該直接看到文章列表。

### 17.6 日常使用

- **電源**。照第 16.1 節讓 Mac 不睡眠。重新開機後要登入 Mac，CMS 才會啟動，約需要幾分鐘。
- **重新啟動 CMS**。執行 `launchctl kickstart -k gui/$(id -u)/blog.cms`。更新程式碼時，先照第 9 節更新套件與建置。
- **查 log**。`backend/logs/` 的 `cms.log` 與 `cloudflared.log`。
- **更新 `cloudflared`**。它不會自動更新。換掉執行檔後執行 `launchctl kickstart -k gui/$(id -u)/blog.cloudflared`。
- **裝置遺失**。見 [`cloud-ec2.md`](cloud-ec2.md) 第 10 節。
- **停用**。對三個名稱執行 `launchctl bootout gui/$(id -u)/blog.<名稱>`，再刪除對應的 plist。

## 本機與雲端共用程式

本機與雲端都透過 GitHub API 發布。GitHub App 和背景發布工作見 [portable-cms.md](portable-cms.md)，雲端見第 13 節。
