import { useEffect, useState } from "react";
import { api, type Snapshot } from "./api.ts";
import { DiffView } from "./diff-view.tsx";

const time = new Intl.DateTimeFormat("zh-TW", { dateStyle: "short", timeStyle: "short" });

type Props = {
  docId: string;
  /** The Markdown in the editor, which a restore replaces. */
  current: string;
  /** Why the current text cannot be saved; restoring then would lose it, so the button is off. */
  blocked?: string;
  onRestore: (id: number) => void;
};

export function SnapshotPanel({ docId, current, blocked, onRestore }: Props) {
  const [snapshots, setSnapshots] = useState<Snapshot[]>();
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<Snapshot>();

  useEffect(() => {
    api.snapshots(docId).then(setSnapshots, (e) => setError(e instanceof Error ? e.message : String(e)));
  }, [docId]);

  if (error) return <p className="banner">無法讀取快照：{error}</p>;
  if (!snapshots) return <aside className="snapshots">載入中…</aside>;
  return (
    <aside className="snapshots" aria-label="草稿快照">
      <h2>草稿快照</h2>
      {snapshots.length === 0 && <p className="hint">這段編輯期間還沒有快照。發布後快照會清除。</p>}
      <ul>
        {snapshots.map((s) => (
          <li key={s.id}>
            <button type="button" aria-pressed={selected?.id === s.id} onClick={() => setSelected(s)}>
              {time.format(new Date(s.created_at))} · {s.markdown.length} 字
            </button>
          </li>
        ))}
      </ul>
      {selected && (
        <>
          {selected.markdown === current ? (
            <p className="hint">和目前的內容相同。</p>
          ) : (
            <>
              <p className="hint">還原後，內文會少了「-」的行，多出「+」的行：</p>
              <DiffView label="還原這個快照會改變的內文" before={current} after={selected.markdown} />
            </>
          )}
          <details>
            <summary>快照全文</summary>
            <pre className="snapshot-text">{selected.markdown}</pre>
          </details>
          <button
            type="button"
            disabled={blocked !== undefined || selected.markdown === current}
            onClick={() => {
              if (window.confirm("用這個快照取代目前的 Markdown？目前內容會先存成快照。")) onRestore(selected.id);
            }}
          >
            還原這個快照
          </button>
          {blocked && <p className="hint">目前的修改還不能儲存（{blocked}），修正後才能還原，以免遺失。</p>}
        </>
      )}
    </aside>
  );
}
