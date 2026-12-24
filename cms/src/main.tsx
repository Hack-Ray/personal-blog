import { StrictMode, useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { AnalyticsPage } from "./analytics-page.tsx";
import { EMPTY_METADATA, SIGNED_IN, SIGNED_OUT, api, errorMessage, isAccessError, type Draft, type SignInMethod } from "./api.ts";
import { ArticleList } from "./article-list.tsx";
import { TEMPLATES, templateMarkdown } from "./article-templates.ts";
import { AuditPage } from "./audit-page.tsx";
import { Editor } from "./editor.tsx";
import { ImagesPage } from "./images-page.tsx";
import { confirmLeave } from "./leave-guard.ts";
import { ProfilePage } from "./profile-page.tsx";
import { Releases } from "./releases.tsx";
import { useRetryAfterSignIn } from "./retry.ts";
import { ReviewPage } from "./review-page.tsx";
import { CHECK_INTERVAL_MS, endsSoon, expiryNotice } from "./session-expiry.ts";
import { AccessExpired, SignIn } from "./sign-in.tsx";
import { TaxaPage } from "./taxa-page.tsx";
import { isSlug } from "./taxa.ts";
import "./styles.css";

type Route =
  | { page: "list" }
  | { page: "new" }
  | { page: "releases" }
  | { page: "profile" }
  | { page: "taxa" }
  | { page: "images" }
  | { page: "analytics" }
  | { page: "review" }
  | { page: "audit" }
  | { page: "edit"; docId: string };

function parseRoute(hash: string): Route {
  const edit = /^#\/edit\/([0-9A-Z]{26})$/.exec(hash);
  if (edit) return { page: "edit", docId: edit[1]! };
  if (hash === "#/new") return { page: "new" };
  if (hash === "#/profile") return { page: "profile" };
  if (hash === "#/taxa") return { page: "taxa" };
  if (hash === "#/images") return { page: "images" };
  if (hash === "#/analytics") return { page: "analytics" };
  if (hash === "#/review") return { page: "review" };
  if (hash === "#/audit") return { page: "audit" };
  return hash === "#/releases" ? { page: "releases" } : { page: "list" };
}

function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(location.hash));
  useEffect(() => {
    let shown = location.hash;
    const onChange = () => {
      if (!confirmLeave()) {
        history.replaceState(null, "", shown || "#/");
        return;
      }
      shown = location.hash;
      setRoute(parseRoute(location.hash));
    };
    addEventListener("hashchange", onChange);
    return () => removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

function NewArticle() {
  const [title, setTitle] = useState("");
  const [topic, setTopic] = useState({ slug: "", name: "" });
  const [template, setTemplate] = useState(TEMPLATES[0]!.id);
  const [error, setError] = useState("");
  const [creating, setCreating] = useState(false); // disables the button, so a second click cannot make a second draft
  const valid = isSlug(topic.slug) && topic.name.trim() !== "";
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError("");
    try {
      const d = await api.create({ title, topic, tags: [], markdown: templateMarkdown(template), ...EMPTY_METADATA });
      location.replace(`#/edit/${d.doc_id}`);
    } catch (err) {
      setError(errorMessage(err));
      setCreating(false);
    }
  };
  return (
    <form className="new-article" onSubmit={submit}>
      <h1>新增文章</h1>
      <label className="field">
        <span>標題</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label className="field">
        <span>Topic slug</span>
        <input value={topic.slug} onChange={(e) => setTopic({ ...topic, slug: e.target.value })} placeholder="backend" />
      </label>
      <label className="field">
        <span>Topic 名稱</span>
        <input value={topic.name} onChange={(e) => setTopic({ ...topic, name: e.target.value })} placeholder="Backend" />
      </label>
      <label className="field">
        <span>範本</span>
        <select value={template} onChange={(e) => setTemplate(e.target.value)}>
          {TEMPLATES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </select>
      </label>
      {error && <p className="banner">{error}</p>}
      <button type="submit" className="button-primary" disabled={!valid || creating}>
        建立草稿
      </button>
      <a href="#/">取消</a>
    </form>
  );
}

function EditArticle({ docId }: { docId: string }) {
  const [draft, setDraft] = useState<Draft>();
  const [error, setError] = useState("");
  const load = useCallback(() => {
    setError("");
    api.draft(docId).then(setDraft, (e) => setError(String(e)));
  }, [docId]);
  useEffect(load, [load]);
  useRetryAfterSignIn(error !== "", load);
  if (error) return <p className="banner">{error}</p>;
  return draft ? <Editor key={`${draft.doc_id}@${draft.revision}`} draft={draft} onReload={load} /> : <p>載入中…</p>;
}

/** Where signing in again after the session ended must not reset what the author typed. */
const KEEPS_TEXT: Route["page"][] = ["new", "profile", "edit"];

function Page({ route, method }: { route: Route; method: SignInMethod }) {
  switch (route.page) {
    case "list":
      return <ArticleList method={method} />;
    case "new":
      return <NewArticle />;
    case "releases":
      return <Releases />;
    case "profile":
      return <ProfilePage />;
    case "taxa":
      return <TaxaPage />;
    case "images":
      return <ImagesPage />;
    case "analytics":
      return <AnalyticsPage />;
    case "review":
      return <ReviewPage />;
    case "audit":
      return <AuditPage />;
    case "edit":
      return <EditArticle key={route.docId} docId={route.docId} />;
  }
}

function App() {
  const route = useRoute();
  const [signedIn, setSignedIn] = useState<boolean>();
  const [method, setMethod] = useState<SignInMethod>("password");
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [endingSoon, setEndingSoon] = useState(false);
  const [renewing, setRenewing] = useState(false);
  const [signIns, setSignIns] = useState(0);
  const renewButton = useRef<HTMLButtonElement>(null);
  const sessionRequest = useRef(0);
  const checkSession = useCallback(async () => {
    const request = ++sessionRequest.current;
    const s = await api.session();
    if (request !== sessionRequest.current) return; // not an answer from before a sign-in
    const soon = endsSoon(s.expires_at, Date.now());
    setMethod(s.method);
    setSignedIn(s.signed_in);
    setExpiresAt(s.expires_at);
    setEndingSoon(soon);
    if (!soon) setRenewing(false); // renewed in another tab
  }, []);
  useEffect(() => {
    if (!signedIn) return;
    // Compared with the clock each time, because a long timeout stands still while a laptop sleeps.
    const timer = setInterval(() => {
      if (!endsSoon(expiresAt, Date.now())) return;
      setEndingSoon(true);
      checkSession().catch(() => {}); // asks again next time; api.ts reports a session that ended
    }, CHECK_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [signedIn, expiresAt, checkSession]);
  useEffect(() => {
    checkSession().catch((e) => {
      if (isAccessError(e)) setMethod("cloudflare");
      setSignedIn(false);
    });
    const onSignedOut = () => setSignedIn(false);
    addEventListener(SIGNED_OUT, onSignedOut);
    return () => removeEventListener(SIGNED_OUT, onSignedOut);
  }, [checkSession]);
  // Keeps the page mounted under the sign-in overlay, so an editor whose
  // session expired keeps its unsaved text.
  const [everSignedIn, setEverSignedIn] = useState(false);
  if (signedIn && !everSignedIn) setEverSignedIn(true);
  const closeRenewal = () => {
    flushSync(() => setRenewing(false)); // the button is inert until then
    renewButton.current?.focus();
  };
  if (signedIn === undefined) return <p>載入中…</p>;
  return (
    <>
      {everSignedIn && (
        <div inert={!signedIn || renewing}>
          {/* The other pages start over, as what they asked for may have failed. */}
          <Page key={KEEPS_TEXT.includes(route.page) ? "" : signIns} route={route} method={method} />
          {signedIn && endingSoon && expiresAt && (
            <p className="banner session-notice" role="status">
              {expiryNotice(expiresAt, method)}
              {method === "password" && (
                <button ref={renewButton} type="button" onClick={() => setRenewing(true)}>
                  現在重新登入
                </button>
              )}
            </p>
          )}
        </div>
      )}
      {!signedIn && method === "cloudflare" && <AccessExpired />}
      {(!signedIn || renewing) && method === "password" && (
        <SignIn
          onClose={signedIn ? closeRenewal : undefined}
          onSignedIn={() => {
            if (!signedIn) setSignIns((n) => n + 1);
            setSignedIn(true);
            setRenewing(false);
            setEndingSoon(false);
            checkSession().catch(() => {});
            dispatchEvent(new Event(SIGNED_IN));
          }}
        />
      )}
    </>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
