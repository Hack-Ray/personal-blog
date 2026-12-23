# Images

A read-only list of every uploaded image: thumbnail, size, upload date, and which article texts or About page fields use it. Unused images show when garbage collection will delete them.

## Sub-features

- Filter buttons with counts: 全部, 未使用 (`aria-pressed`), with a count and total size of what is shown.
- Article links to the editor (plain text for an article pending deletion), labelled 只在已發布版本 / 只在草稿快照 when the current draft dropped the image.
- Profile links 自我介紹, 最近在做的事, 頭像 and 作品封面圖.

## How to get to it (user POV)

From the list, `圖片管理` (`#/images`).

## Driving it with Playwright

- `node ../scripts/shots.mjs <out> images` for the layout at both widths.
- Upload through `POST /api/images` (multipart `file`), reference one from a draft, reload, and expect the article link on that row and `未使用` on the other. Rows are findable by the thumbnail link's `href="/api/images/<id>"`.
- Click `未使用（n）` and expect only unused rows.

## Gotchas

- A fresh upload already has a deletion date. `下次清理時開始計算 7 天` appears only after an image that was in use loses its last reference, until maintenance runs.
- With `--empty` there are no images; upload some first.
