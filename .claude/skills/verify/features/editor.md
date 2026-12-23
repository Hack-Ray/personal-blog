# Editor

Writing and publishing one article: title, topic, tags, series, cover, excerpt, slug, Markdown body with live preview, snapshots, image upload and publish.

## Sub-features

- Autosave status (已儲存 / 未儲存 / 衝突), snapshots (快照), insert image (插入圖片), publish (發布).
- Sign-in expiry notice at the bottom of the screen (every page has it) from 30 minutes before the session ends, with 現在重新登入 in password mode.
- Taxon pickers for Topic, Tags and 系列 (`taxon-picker.tsx`).
- Preview pane rendered from the Markdown textarea (`aria-label="Markdown"`), with a 手機寬度預覽 toggle (`aria-pressed`) that narrows its text to 358px, as on a 390px phone.

## How to get to it (user POV)

From the list, click an article title (`#/edit/<doc_id>`), or `新增文章` (`#/new`), whose 範本 select fills the new draft with headings and hint lines.

## Driving it with Playwright

- `node ../scripts/shots.mjs <out> edit new` for the layout.
- Autosave: type into `getByRole('textbox', { name: 'Markdown' })`, wait for `已儲存`, reload, and expect the typed text to remain.
- Template: create an article with a 範本 other than 空白, click `發布`, and expect the dialog to count the hint lines still in the text.
- Expiry notice: set `expires_at` of the `admin_sessions` row to 20 minutes from now, reload, and expect `登入將在 HH:MM 過期`; sign in again through 現在重新登入 and expect it to go.

## Gotchas

- 手機寬度預覽 is hidden up to 416px, where the preview is phone sized anyway. Measure it at 1280px.
- 發布 cannot complete on this instance (no GitHub settings); only the confirmation UI can be checked.
- The toolbar is sticky: after scrolling, `發布` must still be inside the viewport (`getBoundingClientRect().top >= 0`). At 390px it wraps to two rows.
