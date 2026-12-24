# Backend

CMS API (FastAPI + PostgreSQL), per Addendum 01 (ART-020, ART-021) and Addendum 02 (PUB-001). It runs on your computer by default; the same code runs in a container on a cloud host (`docs/cloud-ec2.md`, `docs/cloud-tailscale.md`, `docs/cms-deployment.md`).

Every `/api/*` route except `/api/session` needs a signed-in admin. Keep binding to `127.0.0.1`, locally and in the cloud, where the host forwards to it.

## Run locally

To try the CMS or work on it without installing uv or Node: `docker compose -f backend/compose.dev.yaml up --build --wait` from the repo root, on its own database (section 15 of the guide below).

Step-by-step guide (Docker, first run, daily use, backup and restore): [`docs/local-setup.md`](../docs/local-setup.md).

```sh
cp .env.example .env                 # then fill in DEPLOY_REPO, CONTENT_REPO and CMS_GITHUB_TOKEN
docker compose up -d                 # PostgreSQL 16 on 127.0.0.1:5432
uv sync
uv run --env-file .env alembic upgrade head
uv run --env-file .env python -m blog.auth   # set the admin password (asked twice, 12+ characters)
(cd ../cms && npm ci && npm run build)       # CMS UI, served at /admin/
uv run --env-file .env uvicorn blog.api:app --host 127.0.0.1 --port 8000
```

Started this way, the CMS does not run the due maintenance; `scripts/start.sh` does, or run `uv run --env-file .env python -m blog.maintenance`.

`--env-file .env` loads the settings; the backend itself reads only environment variables.

CMS: http://127.0.0.1:8000/admin/ · API docs: http://127.0.0.1:8000/docs

## Backup and restore

`scripts/start.sh` (the normal way to start the CMS) starts the database, takes a backup, applies migrations, runs due maintenance and starts the server in the background, logging to `logs/cms.log`; `scripts/start.sh --log` keeps it in the terminal, and `scripts/stop.sh` stops it. If the backup fails while migrations are pending, it stops. While running, the CMS backs up again every `BACKUP_EVERY_HOURS` (default 24; `BACKUP_KEEP` keeps the newest N). `backups/` is git-ignored; copy it to cloud storage, or set `BACKUP_TARGET` to another folder or an `s3://` prefix.

```sh
scripts/backup.sh                         # writes backups/blog-<UTC>.dump and .sha256
scripts/restore.sh backups/<file>.dump    # replaces the whole database, then migrates
uv run --env-file .env python -m blog.maintenance   # due purges, version cleanup, image GC
```

Both scripts default to the Docker Compose database; `--url <DATABASE_URL>` targets any PostgreSQL, passing the password through `PGPASSWORD` rather than the command line. See `docs/local-setup.md` sections 10–12 and, for a cloud database, `docs/cms-deployment.md` section 4.

## Test

Tests drop and recreate the schema, so point them at a disposable database. The snapshot contract tests run the frontend parser with Node 22, so install the frontend dependencies first:

```sh
docker compose exec db createdb -U blog blog_test
(cd ../frontend && npm ci)
TEST_DATABASE_URL=postgresql+psycopg://blog:blog@127.0.0.1:5432/blog_test uv run pytest
```

`-n auto` runs them on every CPU core, as CI does; each worker creates and uses `blog_test_gw0`, `blog_test_gw1`, and so on, so the user needs permission to create databases.

CI also runs `uv run ruff check` and `uv run ruff format --check`; `uv run ruff format` fixes the formatting.

## Sign-in

- One administrator. The password is stored as a salted scrypt hash; `python -m blog.auth` sets or changes it and signs out every session.
- `POST /api/session` with `{"password": …}` (at most 1024 characters) sets an `HttpOnly`, `SameSite=Strict` session cookie. A session ends 3 days after sign-in, or after 1 day unused. Only the SHA-256 of the token is stored. `GET /api/session` returns when the session ends as `expires_at` (behind Cloudflare Access, the token's `exp`), null when signed out. `DELETE /api/session` signs out; `DELETE /api/sessions` signs out every browser.
- Failed sign-ins are counted per client address in the database, before the password is checked. After 5, that address waits 30 seconds, doubling with each further failure up to 15 minutes; it starts again from zero an hour after the last counted attempt. Behind a proxy, uvicorn takes the address from `X-Forwarded-For` only when the proxy's address is in `FORWARDED_ALLOW_IPS` (default `127.0.0.1,::1`); otherwise every browser counts as the proxy and shares one limit. To clear a wait by hand, run `DELETE FROM sign_in_attempts`. At most 2 password checks (about 32 MiB each) run at once; others wait up to 10 seconds, then get 503.
- 更新網站 refuses a new release within 30 seconds of the previous one. Limit request size and rate per address at the proxy as well.
- Requests that change data are refused when their `Origin` header names another site.
- Set `COOKIE_SECURE=1` once the CMS is served over HTTPS.
- Behind Cloudflare Access (all three `CLOUDFLARE_ACCESS_*` set), password sign-in is off: every request except `/healthz` needs a valid `Cf-Access-Jwt-Assertion` for an allowed email, and the CMS keeps no session of its own (`blog/cloudflare_access.py`, `docs/cloud-ec2.md`).

## Update the site

In the CMS, 網站發布 → 更新網站 queues a release job (`POST /api/release-jobs`, run by the CMS process) that exports the published content, commits it to `CONTENT_REPO` through the GitHub API, and starts the `deploy.yml` workflow with that commit. `POST /api/releases/refresh` asks GitHub about each dispatched release's workflow run and records whether it went live, was superseded (a newer commit, or a queued run cancelled by a newer one), or failed; a run not listed within 30 minutes counts as failed. The CMS polls it while a release is in flight. The latest release can be retried when its push, dispatch or build failed, when it stopped at exported or pushed, or when a code deploy superseded it. A retry follows only a run newer than the failed one.

One release or retry runs at a time (a Postgres advisory lock; a second request gets 409). Before exporting, the CMS checks that the content branch's HEAD is the commit of its own last release; anything else means another CMS (or a manual push) wrote to it, and the release is refused. Use one CMS at a time ([`docs/local-setup.md`](../docs/local-setup.md), section 12).

| Variable | Purpose |
|---|---|
| `CONTENT_REPO`, `CONTENT_BRANCH` | `owner/name` of the content repo and its branch (default `main`), written through the GitHub API (`docs/portable-cms.md`) |
| `GITHUB_AUTH`, `GITHUB_APP_*` | GitHub App authentication instead of `CMS_GITHUB_TOKEN` (`docs/portable-cms.md`) |
| `DEPLOY_REPO` | your fork of this repo, e.g. `you/personal-blog`, whose `deploy.yml` a release starts |
| `CMS_GITHUB_TOKEN` | fine-grained token with Actions read/write on `DEPLOY_REPO` and Contents read/write on `CONTENT_REPO`; without credentials or `DEPLOY_REPO` releases stop at "無法啟動部署" |
| `DEPLOY_WORKFLOW`, `DEPLOY_REF`, `GITHUB_API_URL` | defaults `deploy.yml`, `main`, `https://api.github.com` |

## Version retention

After a release goes live, and whenever `blog.maintenance` runs, old Published Versions are deleted when all of these hold: the version is outside the article's newest 3; neither the live release nor any release still in progress contains it; a newer version was published before a release that has gone live; and the article is not pending deletion. Images those versions referenced then fall to the normal 7-day image garbage collection.

## What a release exports

Each article is exported at its latest Published Version, with `published_at` set to its first publication (`articles.first_published_at`, kept through republishing and version retention). Drafts and never-published articles are not exported. Nothing is committed when the published content has not changed. If 更新網站 fails after the commit was created but before the release is recorded, pressing it again makes a new commit on the same parent; the unrecorded one is never published.

## About page profile

`GET /api/profile` returns `{revision, content, updated_at}`; `PUT /api/profile` with `{revision, content}` saves it and bumps the revision, or returns 409 with `current_revision` when `revision` is stale. `content` is `name`, `headline`, `location`, `avatar`, `intro` and `now` (Markdown), `links`, `experience`, `projects` and `site` (`title`, `description`, `footer`, `aliases`, FE-009; a row without `site` reads as `Personal Blog` with no description); URLs must start with `https://` or `mailto:`. The single row is created by migration 0008. The exporter writes it as `profile.json`, so a profile change alone makes a new release.

## Draft snapshots

Before an Auto Save overwrites the draft, the Markdown it replaces is kept as a snapshot: on the first change of an editing cycle, then at most once per 10 minutes, and immediately for any change of 500 characters or more. Each article keeps its latest 50. Publishing clears them. `GET /api/articles/{doc_id}/snapshots` lists them and `POST /api/articles/{doc_id}/snapshots/{id}/restore` with `base_revision` writes one back through Auto Save, so the content it replaces is snapshotted too.

## Images

`POST /api/images` (multipart `file`) accepts a PNG, JPEG, GIF or WebP up to 10 MB, detected from its bytes. It refuses with 413 an image over 40 million pixels, counting every frame of an animation, or an animation over 300 frames, since decoding holds every pixel in memory. It scales the image down to at most 1440px wide, re-encodes it as WebP (animation kept, EXIF dropped), and returns `![](images/<sha256>.webp)` to put in the Markdown. Uploading the same file again returns the same id, and starts the 7 days of an unused image again. Images uploaded before this change keep their original format. `GET /api/images/{id}` serves it to the editor preview and the CMS's image page. `GET /api/images` lists every image, newest first, with its size, upload time, the articles and About page fields that use it, and, for an unused one, `delete_after` (null until garbage collection has started its 7 days). An article references an image when its Markdown contains an image (inline or reference-style) whose URL starts with `images/`, footnotes included (`blog/markdown.py`). Text in code, plain links and raw HTML `<img>` do not count. The frontend applies the same rule, and both test suites check it against `frontend/test-fixtures/image-refs.json`. Publishing an article, and saving a profile whose `intro` has one, fails with 422 when a link or image URL breaks the site's URL policy (`blog/url_policy.py`: https, http, mailto, anchors and relative links; `images/` and https images). It is a copy of `frontend/src/content/url-policy.ts`, and the backend, CMS and frontend tests all check it against `frontend/test-fixtures/url-policy.json`. The exporter includes every image the exported articles reference in `images/`, and fails without writing anything if one is missing. An image already in the content repo is not uploaded again: its file name is the hash of its bytes.

Garbage collection runs in `blog.maintenance`: once at start-up through `scripts/start.sh`, and on a schedule for a CMS that stays up. An image is deleted once nothing has referenced it for 7 days, counting references from every Working Draft, Draft Snapshot and Published Version, which includes articles pending deletion, and from the About page's intro, now section and avatar. `GET /api/images` reports the same references.

## Draft and publish protocol

| Request | Body | Result |
|---|---|---|
| `POST /api/articles` | `title`, `topic`, `tags`, `markdown` | 201, new `doc_id` at revision 1 |
| `GET /api/articles/{doc_id}/draft` | | current Working Draft |
| `PUT /api/articles/{doc_id}/draft` | draft fields + `base_revision` | Auto Save; 409 with `current_revision` if `base_revision` is stale |
| `POST /api/articles/{doc_id}/publish` | draft fields + `base_revision` | 201, saves the draft and creates the next Published Version in one transaction |

### Lifecycle

| Request | Allowed from | Result |
|---|---|---|
| `GET /api/articles?state=…` | | list with `first_published_at`, e.g. the Pending Deletion area with `purge_after` |
| `POST /api/articles/{doc_id}/archive` | published | archived; the public URL shows the archive notice |
| `POST /api/articles/{doc_id}/publish` | draft, published, archived | publishing an archived article republishes it under the same `doc_id` |
| `DELETE /api/articles/{doc_id}` | draft, published, archived | Pending Deletion for 30 days; editing and publishing return 409 |
| `POST /api/articles/{doc_id}/restore` | pending deletion | back to the state it had before deletion |
| `POST /api/articles/{doc_id}/purge` | pending deletion | permanent deletion; the `doc_id` is retired and never reused |

Any other transition returns 409. Articles pending deletion for 30 days are purged when the CMS starts.

Publish sends the content the author is looking at, and bumps the revision. An Auto Save sent before the publish therefore arrives with a stale `base_revision` and is rejected instead of overwriting the published content. A database trigger rejects `UPDATE` on `published_versions`.
