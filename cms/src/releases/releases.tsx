import { useCallback, useEffect, useRef, useState } from "react";
import { api, errorMessage, type Release, type ReleaseJob, type ReleaseStatus } from "../api.ts";
import { RELEASE_LABEL } from "../labels.ts";
import { jobPending, jobMessage } from "./release-job.ts";
import { deploying, isSlow, SLOW_AFTER_MINUTES } from "./deploy-delay.ts";
import { useRetryAfterSignIn } from "../retry.ts";
import { tokenWarning } from "./token-warning.ts";

// exported and pushed only last while 更新網站 runs; one left there was cut off.
const RETRYABLE: ReleaseStatus[] = ["exported", "push_failed", "pushed", "dispatch_failed", "failed", "superseded"];
const time = new Intl.DateTimeFormat("zh-TW", { dateStyle: "short", timeStyle: "short" });

const NONE: Release[] = [];

export function Releases() {
  const [answer, setAnswer] = useState<Release[]>();
  const releases = answer ?? NONE;
  const [tokenNotice, setTokenNotice] = useState("");
  useEffect(() => {
    api.githubToken().then((t) => setTokenNotice(tokenWarning(t.expires_at, new Date())), () => {});
  }, []);
  const [submitError, setSubmitError] = useState("");
  const [jobsError, setJobsError] = useState("");
  const [releasesError, setReleasesError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [jobs, setJobs] = useState<ReleaseJob[]>([]);
  const latestJob = jobs[0];
  const busy = submitting || jobs.some(jobPending);
  const submits = useRef(0);
  const loadJobs = useCallback(() => {
    const asked = submits.current;
    return api.releaseJobs().then(
      (list) => {
        if (asked !== submits.current) return; // from before the latest submit, so without its job
        setJobs(list);
        setJobsError("");
      },
      (e) => setJobsError(String(e)),
    );
  }, []);
  useEffect(() => {
    void loadJobs();
    const timer = setInterval(loadJobs, 2000);
    return () => clearInterval(timer);
  }, [loadJobs]);

  const load = useCallback(
    () =>
      api.releases().then(
        (list) => {
          setAnswer(list);
          setReleasesError("");
        },
        (e) => setReleasesError(String(e)),
      ),
    [],
  );
  useEffect(() => void load(), [load, latestJob?.id, latestJob?.status]);
  useRetryAfterSignIn(releasesError !== "", load);
  useEffect(() => {
    if (!releases.some((r) => deploying(r.status))) return;
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [releases, load]);

  // Asked again on each 15 s poll while a deploy is slow, so a resolved incident drops off.
  const [incidents, setIncidents] = useState<{ name: string; url: string }[]>([]);
  useEffect(() => {
    if (!isSlow(releases, new Date())) return;
    let stale = false;
    api.githubStatus().then(
      (s) => !stale && setIncidents(s.incidents),
      () => !stale && setIncidents([]),
    );
    return () => void (stale = true);
  }, [releases]);
  const slow = isSlow(releases, new Date());

  const submit = async (releaseId?: string) => {
    setSubmitting(true);
    setSubmitError("");
    try {
      const job = await api.submitRelease(releaseId);
      submits.current += 1;
      setJobs((previous) => [job, ...previous.filter((item) => item.id !== job.id)]);
    } catch (error) {
      setSubmitError(errorMessage(error));
      await loadJobs();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div className="toolbar">
        <a href="#/">← 文章列表</a>
        <h1>網站發布</h1>
        <button
          type="button"
          className="button-primary"
          disabled={busy}
          onClick={() => void submit()}
        >
          更新網站
        </button>
      </div>
      {tokenNotice && <p className="banner">{tokenNotice}</p>}
      {slow && (
        <p className="banner">
          {incidents.length > 0 ? (
            <>
              部署已等待超過 {SLOW_AFTER_MINUTES} 分鐘。GitHub 目前回報：
              {incidents.map((i, n) => (
                <span key={i.url}>
                  {n > 0 && "、"}
                  <a href={i.url} target="_blank" rel="noreferrer">
                    {i.name}
                  </a>
                </span>
              ))}
            </>
          ) : (
            <>
              部署已等待超過 {SLOW_AFTER_MINUTES} 分鐘，可能是 GitHub Actions 延遲。可到{" "}
              <a href="https://www.githubstatus.com" target="_blank" rel="noreferrer">
                GitHub Status
              </a>{" "}
              查看。
            </>
          )}
        </p>
      )}
      <p className="hint">把所有已發布、已封存的文章與「網站與關於」頁的內容匯出到內容 repo，並啟動 GitHub Pages 部署。</p>
      {latestJob && <p className={latestJob.status === "failed" ? "banner" : "banner ok"} role="status">{jobMessage(latestJob)}</p>}
      {[submitError, jobsError, releasesError].map((error, i) => error && <p key={i} className="banner">{error}</p>)}
      <table className="card-table">
        <thead>
          <tr>
            <th>時間</th>
            <th>狀態</th>
            <th>說明</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {releases.map((r, i) => (
            <tr key={r.id}>
              <td>{time.format(new Date(r.created_at))}</td>
              <td data-label="狀態">{RELEASE_LABEL[r.status]}</td>
              <td>
                {r.detail}
                {r.run_url && (
                  <>
                    {" "}
                    <a href={r.run_url} target="_blank" rel="noreferrer">
                      GitHub Actions
                    </a>
                  </>
                )}
              </td>
              <td className="actions">
                {i === 0 && RETRYABLE.includes(r.status) && (
                  <button type="button" disabled={busy} onClick={() => void submit(r.id)}>
                    重試
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {answer?.length === 0 && <p className="hint">還沒有發布紀錄。</p>}
    </>
  );
}
