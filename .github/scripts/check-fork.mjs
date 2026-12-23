// Checks that a fork's GitHub settings are complete enough to deploy, following
// docs/fork-and-deploy.md steps 1–3. Needs the GitHub CLI, signed in as the
// fork's owner; it only reads, and GitHub never shows a secret's value.
//
//   node .github/scripts/check-fork.mjs <owner>/personal-blog
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const GISCUS = ["GISCUS_REPO_ID", "GISCUS_CATEGORY_ID"];

/**
 * `level` is "ok", "error" (a deploy fails or the site is wrong) or "note" (optional).
 * @param {{
 *   repo: { full_name: string, private: boolean, has_issues: boolean, has_discussions: boolean },
 *   pages: { build_type: string, html_url: string } | null,
 *   variables: Record<string, string>,
 *   secrets: string[],
 *   content: { private: boolean, hasManifest: boolean } | null,
 * }} state
 */
export function checkFork({ repo, pages, variables, secrets, content }) {
  const results = [];
  const add = (level, text) => results.push({ level, text });
  const contentRepo = contentRepoOf(repo.full_name, variables);

  add(repo.private ? "error" : "ok", repo.private
    ? "fork 是私人的；GitHub 免費方案只支援公開 repo 的 Pages"
    : "fork 是公開的");

  if (!pages) add("error", "GitHub Pages 沒有開啟：Settings → Pages → Source 選 GitHub Actions");
  else if (pages.build_type !== "workflow") add("error", "Pages 的 Source 不是 GitHub Actions：到 Settings → Pages 更改");
  else add("ok", `Pages 由 GitHub Actions 部署：${pages.html_url}`);

  if (variables.APP_CLIENT_ID) {
    if (secrets.includes("APP_PRIVATE_KEY")) add("ok", "用 GitHub App 讀取內容 repo");
    else add("error", "設定了 variable APP_CLIENT_ID，但缺少 secret APP_PRIVATE_KEY");
  } else if (secrets.includes("CONTENT_REPO_TOKEN")) add("ok", "secret CONTENT_REPO_TOKEN 已設定（無法檢查內容與到期日）");
  else add("error", "缺少 secret CONTENT_REPO_TOKEN（只給內容 repo 的 Contents: Read-only）");

  if (!content) add("error", `讀不到內容 repo ${contentRepo}：建立它，或用 variable CONTENT_REPO 指定名稱`);
  else {
    add(content.private ? "ok" : "error", content.private
      ? `內容 repo ${contentRepo} 是私人的`
      : `內容 repo ${contentRepo} 是公開的，任何人都看得到匯出的內容：改成 private`);
    add(content.hasManifest ? "ok" : "error", content.hasManifest
      ? "內容 repo 有 manifest.json"
      : "內容 repo 沒有 manifest.json：先放入空的 Snapshot（第 2 步）");
  }

  const giscus = GISCUS.filter((name) => variables[name]);
  if (giscus.length === 0) add("note", "沒有設定 giscus，網站不顯示留言區");
  else if (giscus.length < GISCUS.length) add("error", `giscus 少設 ${GISCUS.filter((n) => !variables[n]).join("、")}，留言區不會顯示`);
  else if (!variables.GISCUS_REPO && !repo.has_discussions) add("error", "設定了 giscus，但 fork 沒有開啟 Discussions：Settings → General → Features");
  else add("ok", "giscus 已設定");

  if (!repo.has_issues) add("note", "fork 沒有開啟 Issues，所以 workflow 無法開 issue 提醒部署失敗或 token 到期；沒有設定 FEEDBACK_REPO 時，文章底部也沒有回報錯誤的連結");
  if (!variables.GOOGLE_SITE_VERIFICATION) add("note", "沒有設定 GOOGLE_SITE_VERIFICATION（用 DNS 驗證 Search Console 時不需要）");
  return results;
}

/** The repository deploy.yml reads the content from. */
export const contentRepoOf = (fullName, variables) => variables.CONTENT_REPO || `${fullName}-content`;

function api(path, { optional = false } = {}) {
  try {
    return JSON.parse(execFileSync("gh", ["api", path], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
  } catch (error) {
    if (optional && /HTTP 404/.test(error.stderr ?? "")) return null;
    throw new Error(`gh api ${path} 失敗：${(error.stderr || error.message).trim()}`);
  }
}

function readState(name) {
  const repo = api(`repos/${name}`);
  const variables = Object.fromEntries(
    api(`repos/${name}/actions/variables?per_page=30`).variables.map((v) => [v.name, v.value]),
  );
  const contentRepo = contentRepoOf(repo.full_name, variables);
  const branch = variables.CONTENT_BRANCH ? `?ref=${encodeURIComponent(variables.CONTENT_BRANCH)}` : "";
  const content = api(`repos/${contentRepo}`, { optional: true });
  return {
    repo,
    pages: api(`repos/${name}/pages`, { optional: true }),
    variables,
    secrets: api(`repos/${name}/actions/secrets?per_page=100`).secrets.map((s) => s.name),
    content: content && {
      private: content.private,
      hasManifest: api(`repos/${contentRepo}/contents/manifest.json${branch}`, { optional: true }) !== null,
    },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const name = process.argv[2];
  if (!/^[\w.-]+\/[\w.-]+$/.test(name ?? "")) {
    console.error("用法：node .github/scripts/check-fork.mjs <你的帳號>/personal-blog");
    process.exit(2);
  }
  try {
    const results = checkFork(readState(name));
    const marks = { ok: "✓", error: "✗", note: "–" };
    for (const { level, text } of results) console.log(`${marks[level]} ${text}`);
    const errors = results.filter((r) => r.level === "error").length;
    console.log(errors ? `\n${errors} 項要處理，步驟見 docs/fork-and-deploy.md。` : "\n必要的設定都有了。");
    process.exitCode = errors ? 1 : 0;
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
