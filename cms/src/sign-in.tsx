import { useState } from "react";
import { ApiError, api } from "./api.ts";

/** `onClose` is there while the author is still signed in and can go back to the page. */
export function SignIn({ onSignedIn, onClose }: { onSignedIn: () => void; onClose?: () => void }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.signIn(password);
      setPassword("");
      onSignedIn();
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 401
          ? "密碼錯誤。"
          : err instanceof ApiError && err.status === 429
            ? `失敗次數過多，請 ${err.message.match(/in (\d+) seconds/)?.[1] ?? "幾"} 秒後再試。`
            : err instanceof ApiError && err.status === 503
              ? "同時有太多登入嘗試，請稍後再試。"
              : String(err),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="sign-in-title" onKeyDown={(e) => e.key === "Escape" && onClose?.()}>
      <form className="sign-in" onSubmit={submit}>
        <h1 id="sign-in-title">登入 CMS</h1>
        <label className="field">
          <span>管理員密碼</span>
          <input type="password" autoComplete="current-password" maxLength={1024} value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
        </label>
        {error && <p className="banner">{error}</p>}
        <button type="submit" className="button-primary" disabled={busy || password === ""}>
          登入
        </button>
        {onClose && (
          <button type="button" onClick={onClose}>
            取消
          </button>
        )}
      </form>
    </div>
  );
}

export function AccessExpired() {
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="access-expired-title">
      <div className="sign-in">
        <h1 id="access-expired-title">登入已過期</h1>
        <p>這個 CMS 透過 Cloudflare Access 登入。請重新載入頁面再登入一次。</p>
        <button type="button" onClick={() => location.reload()}>
          重新載入
        </button>
      </div>
    </div>
  );
}
