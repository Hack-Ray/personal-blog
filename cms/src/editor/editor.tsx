import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { SIGNED_IN, api, errorMessage, type Draft, type DraftContent, type PublishedContent, type TaxonKind, type TaxonUsage } from "../api.ts";
import { DraftSync, type SyncStatus } from "./draft-sync.ts";
import { statusLabel, unsavedReason } from "./editor-status.ts";
import { STATE_LABEL } from "../labels.ts";
import { useLeaveGuard } from "../leave-guard.ts";
import { mermaidSources } from "../markdown/article-syntax.ts";
import { type Diagram, type Highlight, loadHighlighter, loadMermaid, renderPreview, scrollToAnchor } from "../markdown/preview.ts";
import { isSaveShortcut } from "./save-shortcut.ts";
import { useScrollSync } from "./scroll-sync.tsx";
import { SnapshotPanel } from "./snapshot-panel.tsx";
import { imageIds } from "./cover.ts";
import { brokenPostLinks, hasPostLinks } from "./article-links.ts";
import { type Format, formatEdit, formatShortcut } from "./markdown-format.ts";
import { emptyAltCount, imageInsertionPoint, nextEmptyAlt } from "./image-alt.ts";
import { DiffView } from "./diff-view.tsx";
import { changedFields } from "./published-diff.ts";
import { URL_POLICY, prePublishWarnings, urlProblems } from "./publish-checks.ts";
import { readingMinutes, wordCount } from "../markdown/reading.ts";
import { TaxonPicker } from "./taxon-picker.tsx";
import { onSlugBlur, publicPath, slugSaveFailed, type SlugStatus } from "./slug.ts";

// Waits for a pause in typing, so a diagram is not re-rendered on every keystroke.
const DIAGRAM_DELAY_MS = 400;

function useDiagrams(markdown: string): Diagram {
  const [rendered, setRendered] = useState<ReadonlyMap<string, string>>(new Map());
  useEffect(() => {
    if (!/mermaid/i.test(markdown)) return;
    const sources = mermaidSources(markdown);
    const missing = [...new Set(sources)].filter((s) => !rendered.has(s));
    if (missing.length === 0) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const render = await loadMermaid().catch(() => undefined);
      const next = new Map([...rendered].filter(([s]) => sources.includes(s)));
      for (const s of missing) {
        if (stale || !render) return;
        next.set(s, await render(s));
      }
      if (!stale) setRendered(next);
    }, DIAGRAM_DELAY_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [markdown, rendered]);
  return useCallback((source) => rendered.get(source), [rendered]);
}

// Outlives the page, so the next article opens the same way. A reload starts over.
let lastPhonePreview = false;

const FORMATS: { format: Format; label: string; title: string }[] = [
  { format: "bold", label: "粗體", title: "粗體（Ctrl+B 或 ⌘+B）" },
  { format: "link", label: "連結", title: "連結（Ctrl+K 或 ⌘+K）" },
  { format: "code", label: "程式碼", title: "程式碼，選取多行時是程式碼區塊（Ctrl+E 或 ⌘+E）" },
  { format: "callout", label: "提示框", title: "提示框，NOTE 可改成 TIP、IMPORTANT、WARNING 或 CAUTION" },
];

function Field({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <label className={wide ? "field field-wide" : "field"}>
      <span>{label}</span>
      {children}
    </label>
  );
}

// Saved on its own when the field loses focus or on Ctrl/⌘+S, not through DraftSync: the slug
// is not part of a Published Version and changes the URL without republishing.
function SlugField({ docId, initial }: { docId: string; initial: string | null }) {
  const id = useId();
  const [saved, setSaved] = useState(initial);
  const [text, setText] = useState(initial ?? "");
  const [status, setStatus] = useState<SlugStatus>({ kind: "idle" });

  const save = async (slug: string | null) => {
    setText(slug ?? "");
    setStatus({ kind: "saving" });
    try {
      setSaved((await api.setSlug(docId, slug)).slug);
      setStatus({ kind: "saved" });
    } catch (e) {
      setStatus(slugSaveFailed(e));
    }
  };
  const saveText = () => {
    const next = onSlugBlur(text, saved);
    if (next.kind === "save") void save(next.slug);
    else if (next.kind === "invalid") setStatus(next);
  };

  return (
    <div className="field field-wide">
      <span id={id}>網址 slug（英文小寫、數字、-；留空用文章 ID）</span>
      <input
        aria-labelledby={id}
        value={text}
        aria-invalid={status.kind === "invalid" || status.kind === "taken"}
        onChange={(e) => setText(e.target.value)}
        onBlur={saveText}
        onKeyDown={(e) => isSaveShortcut(e) && !e.repeat && saveText()}
      />
      {status.kind === "idle" && <span className="hint">公開網址：{publicPath(docId, saved)}</span>}
      {status.kind === "saving" && <span className="hint">儲存中…</span>}
      {status.kind === "saved" && (
        <span className="hint">
          已儲存，公開網址：{publicPath(docId, saved)}。下次更新網站後生效，上線過的舊網址會自動轉址。
        </span>
      )}
      {status.kind === "taken" && (
        <span className="field-error">
          這個 slug 已被其他文章使用。
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => void save(status.suggestion)}>
            改用 {status.suggestion}
          </button>
        </span>
      )}
      {status.kind === "invalid" && <span className="field-error">{status.message}</span>}
      {status.kind === "error" && <span className="field-error">slug 儲存失敗：{status.message}</span>}
    </div>
  );
}

/** The banner is above the fields, off the screen of a phone whose publish button sticks to the bottom. */
const showBanner = (el: HTMLElement | null) => {
  el?.scrollIntoView({ block: "center" }); // clear of the sticky toolbar, however many lines it has
};

export function Editor({ draft, onReload }: { draft: Draft; onReload: () => void }) {
  const [content, setContent] = useState<DraftContent>(draft);
  const [taxa, setTaxa] = useState<Partial<Record<TaxonKind, TaxonUsage[]>>>({});
  const [status, setStatus] = useState<SyncStatus>({ kind: "saved" });
  const [notice, setNotice] = useState("");
  const [publishError, setPublishError] = useState("");
  const [state, setState] = useState(draft.state);
  const [published, setPublished] = useState<PublishedContent | null>(null);
  const [showDiff, setShowDiff] = useState(false);
  const [uploading, setUploading] = useState(0);
  const [phonePreview, setPhonePreview] = useState(lastPhonePreview);
  const [previewing, setPreviewing] = useState(false); // on a narrow screen, which shows one pane at a time
  const [showSnapshots, setShowSnapshots] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const sync = useRef<DraftSync>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const previewPane = useRef<HTMLDivElement>(null);
  useScrollSync(textarea, previewPane);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.taxa().then(setTaxa, () => undefined);
  }, []);

  // Without it the editor only lacks the note about unpublished changes.
  const publishedRequest = useRef(0);
  const loadPublished = useCallback(async () => {
    const request = ++publishedRequest.current;
    setPublished(null);
    const latest = await api.published(draft.doc_id).catch(() => null);
    if (request === publishedRequest.current) setPublished(latest); // not an answer from before a publish
  }, [draft.doc_id]);
  useEffect(() => void loadPublished(), [loadPublished]);

  useEffect(() => {
    const current = new DraftSync(api, draft.doc_id, { revision: draft.revision, content: draft }, setStatus);
    sync.current = current;
    const flush = () => void current.flush();
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isSaveShortcut(e)) return;
      e.preventDefault(); // the browser's own "save page"
      if (!e.repeat) flush();
    };
    addEventListener(SIGNED_IN, flush);
    addEventListener("keydown", onKeyDown);
    return () => {
      removeEventListener(SIGNED_IN, flush);
      removeEventListener("keydown", onKeyDown);
      void current.close();
    };
  }, [draft]);

  const covers = useMemo(() => imageIds(content.markdown), [content.markdown]);
  const noAlt = useMemo(() => emptyAltCount(content.markdown), [content.markdown]);
  const badUrls = useMemo(() => urlProblems(content.markdown), [content.markdown]);
  const length = useMemo(
    () => `${wordCount(content.markdown).toLocaleString()} 字，閱讀約 ${readingMinutes(content.markdown)} 分鐘`,
    [content.markdown],
  );
  const unpublished = useMemo(
    () => (state === "published" && published ? changedFields(published, content) : []),
    [state, published, content],
  );
  const topicValid = unsavedReason(content) === undefined;
  const label = statusLabel(status, content, sync.current?.current ?? draft);
  // Leaving the editor saves pending edits on the way out; edits that cannot
  // be saved (invalid Topic, conflict, failed save) would be lost.
  const stuck = label.kind === "unsaved" || label.kind === "conflict" || label.kind === "error";
  useLeaveGuard(label.kind !== "saved", stuck ? "這篇文章有無法儲存的修改，離開會遺失它們。確定要離開嗎？" : undefined);
  const [copied, setCopied] = useState("");
  const copyMarkdown = () =>
    navigator.clipboard.writeText(content.markdown).then(
      () => setCopied("已複製 Markdown。"),
      () => setCopied("無法複製，請手動選取 Markdown 複製。"),
    );
  const discardAndReload = () => {
    if (window.confirm("重新載入會捨棄這裡未儲存的修改，改用伺服器上的版本。確定嗎？")) onReload();
  };

  const update = (next: DraftContent) => {
    setContent(next);
    if (unsavedReason(next) === undefined) sync.current?.edit(next);
  };

  const publishing = useRef(false);
  const publish = async () => {
    if (publishing.current) return; // a double click would publish twice
    publishing.current = true;
    await publishOnce().finally(() => (publishing.current = false));
  };
  const publishOnce = async () => {
    const warnings = prePublishWarnings(content);
    if (hasPostLinks(content.markdown)) {
      const links = api.list().then((articles) => brokenPostLinks(content.markdown, articles, draft.doc_id));
      warnings.push(...(await links.catch(() => ["無法讀取文章列表，沒有檢查站內連結"])));
    }
    if (warnings.length > 0 && !window.confirm(`發布前請確認：\n\n${warnings.map((w) => `・${w}`).join("\n")}\n\n仍要發布嗎？`)) return;
    setNotice("");
    setPublishError("");
    const current = sync.current!;
    const result = await current.publish();
    if (!result) {
      if (current.status.kind === "error") setPublishError(current.status.message);
      return;
    }
    setState("published");
    setShowDiff(false);
    void loadPublished();
    setNotice(`已發布第 ${result.version} 版。到「網站發布」更新網站後才會出現在網站上。`);
  };

  const latest = useRef(content);
  latest.current = content;

  const insertImages = async (files: File[]) => {
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (images.length === 0) return;
    setUploadError("");
    setUploading((n) => n + images.length);
    for (const file of images) {
      try {
        const { markdown } = await api.uploadImage(file);
        const el = textarea.current;
        const md = latest.current.markdown;
        const caret = el ? el.selectionStart : md.length;
        const at = imageInsertionPoint(md, caret);
        const snippet = `${at > 0 && md[at - 1] !== "\n" ? "\n" : ""}${markdown}\n`;
        // The new value moves the caret to the end, so render it now and put the caret back before the next image.
        flushSync(() => update({ ...latest.current, markdown: md.slice(0, at) + snippet + md.slice(at) }));
        const next = at === caret ? at + snippet.length : caret; // stays where the author is typing an image's text
        el?.setSelectionRange(next, next);
      } catch (e) {
        setUploadError(`${file.name}：${errorMessage(e)}`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const applyFormat = (format: Format) => {
    const el = textarea.current!;
    const { from, to, insert, select } = formatEdit(el.value, el.selectionStart, el.selectionEnd, format);
    el.focus();
    el.setSelectionRange(from, to);
    // Deprecated, but the only way to change the text that the browser's undo can take back.
    if ((insert || from !== to) && !document.execCommand(insert ? "insertText" : "delete", false, insert)) {
      const markdown = el.value.slice(0, from) + insert + el.value.slice(to);
      flushSync(() => update({ ...latest.current, markdown }));
    }
    el.setSelectionRange(...select);
  };

  /** Puts the caret in the brackets of the next image without alternative text, starting over after the last. */
  const goToEmptyAlt = () => {
    flushSync(() => setPreviewing(false));
    const el = textarea.current!;
    const at = nextEmptyAlt(content.markdown, el.selectionStart);
    if (at !== undefined) el.setSelectionRange(at, at);
    el.blur();
    el.focus(); // focusing is what scrolls to the caret
  };

  const restore = async (snapshotId: number) => {
    const restored = await sync.current?.restoreSnapshot(snapshotId);
    if (!restored) return;
    setContent(sync.current!.current);
    setShowSnapshots(false);
    setNotice("已還原快照。");
  };

  const [highlight, setHighlight] = useState<Highlight>();
  useEffect(() => {
    loadHighlighter().then((h) => setHighlight(() => h), () => {});
  }, []);
  const diagram = useDiagrams(content.markdown);
  const preview = useMemo(() => renderPreview(content.markdown, highlight, diagram), [content.markdown, highlight, diagram]);

  return (
    <div className="editor">
      <div className="toolbar">
        <a href="#/">← 文章列表</a>
        <button type="button" aria-expanded={showSnapshots} onClick={() => setShowSnapshots((v) => !v)}>
          快照
        </button>
        <button type="button" onClick={() => fileInput.current?.click()}>
          插入圖片
        </button>
        <input
          ref={fileInput}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          multiple
          hidden
          aria-label="選擇圖片"
          onChange={(e) => {
            void insertImages([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
        <div className="editor-actions">
          <span className={`status status-${label.kind}`} role="status" title="Ctrl+S 或 ⌘+S 立即儲存">
            {label.text}
          </span>
          <span className="state">{STATE_LABEL[state]}</span>
          <button
            type="button"
            className="preview-toggle"
            aria-pressed={previewing}
            onClick={() => {
              flushSync(() => setPreviewing(!previewing));
              previewPane.current!.scrollIntoView({ block: "start" });
            }}
          >
            預覽
          </button>
          <button type="button" className="button-primary" onClick={publish} disabled={status.kind === "conflict" || !topicValid || badUrls.length > 0}>
            發布
          </button>
        </div>
      </div>
      {status.kind === "conflict" && (
        <p className="banner">
          伺服器上的草稿已是第 {status.currentRevision} 版（可能在其他分頁編輯過，或分類被改名、合併），這裡的修改不會再自動儲存。重新載入前，可以先複製這裡的 Markdown。
          <button type="button" onClick={() => void copyMarkdown()}>
            複製 Markdown
          </button>
          <button type="button" onClick={discardAndReload}>
            捨棄修改並重新載入
          </button>
          {copied && <span role="status"> {copied}</span>}
        </p>
      )}
      {notice && <p className="banner ok">{notice}</p>}
      {publishError && <p ref={showBanner} className="banner">發布失敗，或沒有收到結果：{publishError}。重新載入這一頁可以確認有沒有發布。</p>}
      <div className="meta-fields">
        <Field label="標題">
          <input value={content.title} onChange={(e) => update({ ...content, title: e.target.value })} />
        </Field>
        <TaxonPicker
          label="Topic"
          options={taxa.topics ?? []}
          value={content.topic.slug ? [content.topic] : []}
          max={1}
          onChange={(next) => update({ ...content, topic: next[0] ?? { slug: "", name: "" } })}
        />
        <TaxonPicker
          label="Tags"
          options={taxa.tags ?? []}
          value={content.tags}
          onChange={(tags) => update({ ...content, tags })}
        />
        <TaxonPicker
          label="系列（可不選）"
          options={taxa.series ?? []}
          value={content.series ? [content.series] : []}
          max={1}
          onChange={(next) => update({ ...content, series: next[0] ?? null })}
        />
        <Field label="封面圖" wide>
          <select value={content.cover ?? ""} onChange={(e) => update({ ...content, cover: e.target.value || null })}>
            <option value="">第一張圖片（預設）</option>
            {covers.map((id, i) => (
              <option key={id} value={id}>
                {`第 ${i + 1} 張圖片（${id.slice(0, 8)}…）`}
              </option>
            ))}
            {content.cover && !covers.includes(content.cover) && <option value={content.cover}>已不在文章中的圖片</option>}
          </select>
        </Field>
        <Field label="摘要（留空時使用文章開頭）">
          <textarea
            className="excerpt-input"
            value={content.excerpt}
            maxLength={300}
            rows={2}
            onChange={(e) => update({ ...content, excerpt: e.target.value })}
          />
        </Field>
        <SlugField docId={draft.doc_id} initial={draft.slug} />
      </div>
      {badUrls.length > 0 && (
        <p className="hint">
          修正後才能發布：{badUrls.join("、")}（{URL_POLICY}）
        </p>
      )}
      {content.cover && !covers.includes(content.cover) && <p className="hint">封面圖已不在文章中，發布前請重新選擇。</p>}
      {content.cover && covers.includes(content.cover) && (
        <img className="cover-preview" src={`/api/images/${content.cover}`} alt="封面圖預覽" />
      )}
      {uploading > 0 && <p className="hint">圖片上傳中…</p>}
      {uploadError && <p className="banner">圖片上傳失敗 {uploadError}</p>}
      {showSnapshots && <SnapshotPanel docId={draft.doc_id} current={content.markdown} blocked={unsavedReason(content)} onRestore={restore} />}
      <p className="hint">
        {length}
        <span role="status">{noAlt > 0 && `，${noAlt} 張圖片沒有替代文字（也是圖說）`}</span>
        {noAlt > 0 && (
          <>
            {" "}
            <button type="button" onClick={goToEmptyAlt}>
              去填寫
            </button>
          </>
        )}
      </p>
      {published && unpublished.length > 0 && (
        <p className="hint">
          {`有還沒發布的修改（${unpublished.join("、")}），目前發布的是第 ${published.version} 版。`}
          {published.markdown !== content.markdown && (
            <>
              {" "}
              <button type="button" aria-expanded={showDiff} onClick={() => setShowDiff((v) => !v)}>
                內文差異
              </button>
            </>
          )}
        </p>
      )}
      {showDiff && published && unpublished.length > 0 && published.markdown !== content.markdown && (
        <DiffView label={`和已發布的第 ${published.version} 版的內文差異`} before={published.markdown} after={content.markdown} />
      )}
      <div className={previewing ? "split-tools previewing" : "split-tools"}>
        <div className="format-bar" role="group" aria-label="Markdown 格式">
          {FORMATS.map(({ format, label, title }) => (
            <button key={format} type="button" title={title} onMouseDown={(e) => e.preventDefault()} onClick={() => applyFormat(format)}>
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="phone-toggle"
          title="以 390px 寬的手機看到的文章寬度預覽"
          aria-pressed={phonePreview}
          onClick={() => {
            lastPhonePreview = !phonePreview;
            setPhonePreview(lastPhonePreview);
          }}
        >
          手機寬度預覽
        </button>
      </div>
      <div className={previewing ? "split previewing" : "split"}>
        <textarea
          ref={textarea}
          aria-label="Markdown"
          value={content.markdown}
          onChange={(e) => update({ ...content, markdown: e.target.value })}
          onKeyDown={(e) => {
            const format = formatShortcut(e, /Mac|iP/.test(navigator.platform));
            if (!format) return;
            e.preventDefault(); // the browser's own shortcut
            if (!e.repeat && !e.nativeEvent.isComposing) applyFormat(format);
          }}
          onPaste={(e) => {
            const files = [...e.clipboardData.files];
            if (files.some((f) => f.type.startsWith("image/"))) {
              e.preventDefault();
              void insertImages(files);
            }
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            const files = [...e.dataTransfer.files];
            if (files.length > 0) {
              e.preventDefault();
              void insertImages(files);
            }
          }}
          spellCheck={false}
        />
        {/* Preview of the author's own Markdown, same renderer as the public site. */}
        <div ref={previewPane} className={phonePreview ? "preview phone" : "preview"}>
          <div className="article-body" onClick={scrollToAnchor} dangerouslySetInnerHTML={{ __html: preview }} />
        </div>
      </div>
    </div>
  );
}
