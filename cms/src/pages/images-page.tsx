import { useCallback, useEffect, useState } from "react";
import { formatBytes } from "./analytics.ts";
import { api, type ImageUsage } from "../api.ts";
import { PROFILE_LABEL, imageDate, isUnused, olderPlacesLabel, unusedNote } from "./images.ts";
import { STATE_LABEL } from "../labels.ts";
import { useRetryAfterSignIn } from "../retry.ts";

function Usage({ image }: { image: ImageUsage }) {
  if (isUnused(image)) return <span className="state">{unusedNote(image.delete_after)}</span>;
  return (
    <ul>
      {image.articles.map((a) => {
        const title = a.title || "（無標題）";
        const older = olderPlacesLabel(a.places);
        return (
          <li key={a.doc_id}>
            {a.state === "pending_deletion" ? title : <a href={`#/edit/${a.doc_id}`}>{title}</a>}
            {older && <span className="hint">{older}</span>}
            {a.state === "pending_deletion" && <span className="hint">{STATE_LABEL[a.state]}</span>}
          </li>
        );
      })}
      {image.profile.map((part) => (
        <li key={part}>
          <a href="#/profile">{PROFILE_LABEL[part]}</a>
        </li>
      ))}
    </ul>
  );
}

function Row({ image }: { image: ImageUsage }) {
  const url = `/api/images/${image.id}`;
  return (
    <tr>
      <td>
        <a className="thumb" href={url} target="_blank" rel="noreferrer" aria-label={`在新分頁開啟圖片 ${image.id.slice(0, 8)}`}>
          <img src={url} alt="" loading="lazy" width={96} height={72} />
        </a>
      </td>
      <td data-label="大小">{formatBytes(image.byte_size)}</td>
      <td data-label="上傳日期">{imageDate.format(new Date(image.created_at))}</td>
      <td data-label="用在">
        <Usage image={image} />
      </td>
    </tr>
  );
}

export function ImagesPage() {
  const [images, setImages] = useState<ImageUsage[]>();
  const [unusedOnly, setUnusedOnly] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    setError("");
    api.images().then(setImages, (e) => setError(String(e)));
  }, []);
  useEffect(load, [load]);
  useRetryAfterSignIn(error !== "", load);

  const unused = images?.filter(isUnused) ?? [];
  const shown = (unusedOnly ? unused : images) ?? [];

  return (
    <div className="images-page">
      <div className="toolbar">
        <a href="#/">← 文章列表</a>
        <h1>圖片管理</h1>
      </div>
      <p className="hint">文章草稿、草稿快照、已發布版本，以及「網站與關於」的自我介紹、最近在做的事、頭像和作品封面圖，用到的圖片都會保留。沒有地方使用的圖片，7 天後自動刪除。</p>
      {error && <p className="banner">{error}</p>}
      {!images && !error && <p>載入中…</p>}
      {images && (
        <>
          <div className="tabs" role="group" aria-label="篩選圖片">
            <button type="button" aria-pressed={!unusedOnly} onClick={() => setUnusedOnly(false)}>
              全部（{images.length}）
            </button>
            <button type="button" aria-pressed={unusedOnly} onClick={() => setUnusedOnly(true)}>
              未使用（{unused.length}）
            </button>
          </div>
          {shown.length === 0 ? (
            <p className="hint">{images.length === 0 ? "還沒有上傳任何圖片。" : "沒有未使用的圖片。"}</p>
          ) : (
            <>
              <p className="hint">
                {shown.length} 張，共 {formatBytes(shown.reduce((sum, i) => sum + i.byte_size, 0))}
              </p>
              <table className="card-table">
                <thead>
                  <tr>
                    <th>圖片</th>
                    <th>大小</th>
                    <th>上傳日期</th>
                    <th>用在哪裡</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((image) => (
                    <Row key={image.id} image={image} />
                  ))}
                </tbody>
              </table>
            </>
          )}
        </>
      )}
    </div>
  );
}
