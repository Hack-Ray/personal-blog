import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";
import type {
  AnalyticsReport, AuditEntry, DraftContent, ImageUsage, Infrastructure, Release, ReleaseJob, Review, SearchItem, SourceStatus, SystemStatus,
} from "../src/api.ts";
import { PASSWORD } from "./instance.ts";

const SCHEMES = ["light", "dark"] as const;
const WIDTHS = { phone: 390, desktop: 1280 };
const AT = "2026-12-01T00:00:00Z";
const DAYS = ["2026-11-29", "2026-11-30", "2026-12-01"];

const ARTICLE: DraftContent = {
  title: "無障礙檢查",
  topic: { slug: "testing", name: "Testing" },
  tags: [{ slug: "axe", name: "axe" }],
  series: { slug: "checks", name: "檢查" },
  excerpt: "摘要",
  cover: null,
  markdown: [
    "## 小節\n\n段落有 [連結](https://example.com/)、`code` 與註腳[^1]。",
    "> 引言\n\n> [!WARNING]\n> 提示框",
    '```ts title="a.ts" {1}\nconst answer: number = 42; // 註解\n```',
    "```diff\n- old\n+ new\n```",
    "| 欄 | 值 |\n| --- | --- |\n| a | 1 |",
    "[^1]: 註腳內容",
  ].join("\n\n"),
};

const source = (name: SourceStatus["source"], error: string | null): SourceStatus => ({
  source: name, configured: true, synced_at: AT, attempted_at: AT, error, stale: false,
});
const item = (key: string): SearchItem => ({ key, clicks: 3, impressions: 40, ctr: 0.075, position: 4.2 });
const SOURCES = [source("cloudflare", null), source("search_console", "連線逾時")];

const REPORT: AnalyticsReport = {
  start: DAYS[0]!, end: DAYS[2]!, sources: SOURCES,
  traffic: DAYS.map((day, i) => ({ day, requests: 900 + i, page_views: 300 + i, visitors: 90 + i, bytes: 5e6 })),
  traffic_totals: { requests: 2703, page_views: 903, visitors: 273, bytes: 15e6, cache_hit_ratio: 0.8 },
  search: DAYS.map((day, i) => ({ day, clicks: i, impressions: 20 + i, ctr: 0.05, position: 5 })),
  search_totals: { clicks: 3, impressions: 63, ctr: 0.05, position: 5 },
  top_queries: [item("fastapi")], top_pages: [item("https://example.com/posts/a/")],
};
const audited = (path: string, status: number): AuditEntry => ({
  method: "POST", path, status, client: "127.0.0.1", user: null, first_at: AT, last_at: AT, count: 1,
});

// The throwaway CMS has no Cloudflare, Google, AWS or GitHub settings, so these pages would show little without answers.
const ANSWERS: Record<string, unknown> = {
  "/api/analytics": REPORT,
  "/api/review": { articles: [{ doc_id: "01K7M4Y7P65BDCF8AHRTQY7ZQF", title: "這個月的文章", published_at: AT }], analytics: REPORT } satisfies Review,
  "/api/audit": { since: AT, entries: [audited("/api/articles", 201), audited("/api/session", 401)] },
  "/api/system-status": {
    backup: { known: true, at: AT, late: true, error: null },
    deploy: { live_from: AT, latest: "failed", job_failed: true },
  } satisfies SystemStatus,
  "/api/analytics/sync": SOURCES,
  "/api/infrastructure": {
    configured: true, start: DAYS[0]!, end: DAYS[2]!, fetched_at: AT, error: null, instance_id: "i-00000000",
    host: DAYS.map((day) => ({ day, cpu_average: 4, cpu_maximum: 30, network_in: 1e6, network_out: 2e6, status_check_failures: 0 })),
    bucket: "example-backups", bucket_bytes: 5e7, bucket_objects: 12, latest_backup: { key: "a.dump", size: 4e6, modified: AT },
  } satisfies Infrastructure,
  "/api/images": [
    { id: `${"a".repeat(64)}.webp`, byte_size: 90_000, created_at: AT, delete_after: null, articles: [{ doc_id: "01K7M4Y7P65BDCF8AHRTQY7ZQF", title: "文章", state: "published", places: ["snapshot"] }], profile: ["avatar"] },
    { id: `${"b".repeat(64)}.webp`, byte_size: 40_000, created_at: AT, delete_after: AT, articles: [], profile: [] },
  ] satisfies ImageUsage[],
  "/api/releases/refresh": (["building", "failed", "superseded", "deployed"] as const).map((status, i): Release => ({
    id: `release-${i}`, content_commit: `${i}`.repeat(40), status, detail: status === "failed" ? "建置失敗" : null,
    run_url: "https://example.com/run", created_at: AT, updated_at: AT, dispatched_at: AT,
  })),
  "/api/release-jobs": [
    { id: "job", action: "create", requested_release_id: null, release_id: null, status: "failed", detail: "GitHub 沒有回應", created_at: AT, updated_at: AT },
  ] satisfies ReleaseJob[],
  "/api/github-status": { incidents: [{ name: "Actions 延遲", url: "https://example.com/incident" }] },
  "/api/github-token": { configured: true, expires_at: "2026-12-02T00:00:00Z" },
};

/** Each page, and what is on the screen once it has loaded. */
const PAGES: { name: string; open: (page: Page, docId: string) => Promise<void> }[] = [
  {
    name: "sign-in",
    open: async (page) => {
      await page.context().clearCookies();
      await page.goto("/admin/");
      await page.getByLabel("管理員密碼").fill("not the password");
      await page.getByRole("button", { name: "登入" }).click();
      await expect(page.getByText("密碼錯誤。")).toBeVisible();
    },
  },
  {
    name: "article list",
    open: async (page, docId) => {
      await page.goto("/admin/#/");
      await expect(page.locator(`a[href="#/edit/${docId}"]`).first()).toBeVisible();
      await expect(page.getByRole("region", { name: "系統概況" }).locator("strong").first()).toBeVisible();
    },
  },
  {
    name: "new article",
    open: async (page) => {
      await page.goto("/admin/#/new");
      await expect(page.getByRole("button", { name: "建立草稿" })).toBeVisible();
    },
  },
  {
    name: "editor",
    open: async (page, docId) => {
      await page.goto(`/admin/#/edit/${docId}`);
      await expect(page.locator(".preview .callout-warning")).toBeAttached();
      const toggle = page.getByRole("button", { name: "預覽", exact: true });
      if (await toggle.isVisible()) await toggle.click(); // a phone shows one pane at a time
      await expect(page.locator(".preview .callout-warning")).toBeVisible();
      await expect(page.locator(".preview pre.shiki").first()).toBeVisible();
      await page.getByRole("button", { name: "快照", exact: true }).click();
      await expect(page.getByRole("complementary", { name: "草稿快照" })).toBeVisible();
    },
  },
  {
    name: "profile",
    open: async (page) => {
      await page.goto("/admin/#/profile");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.locator("input").first()).toBeVisible();
    },
  },
  {
    name: "taxa",
    open: async (page) => {
      await page.goto("/admin/#/taxa");
      await expect(page.getByText("checks", { exact: true })).toBeVisible();
    },
  },
  {
    name: "images",
    open: async (page) => {
      await page.goto("/admin/#/images");
      await expect(page.getByRole("link", { name: "頭像" })).toBeVisible();
    },
  },
  {
    name: "releases",
    open: async (page) => {
      await page.goto("/admin/#/releases");
      await expect(page.getByText("建置失敗")).toBeVisible();
    },
  },
  {
    name: "analytics",
    open: async (page) => {
      await page.goto("/admin/#/analytics");
      await expect(page.getByText("fastapi")).toBeVisible();
      await expect(page.getByText("備份 bucket 檔案數")).toBeVisible();
    },
  },
  {
    name: "editor's Markdown",
    open: async (page, docId) => {
      await page.goto(`/admin/#/edit/${docId}`);
      await expect(page.getByRole("textbox", { name: "Markdown" })).toBeVisible();
    },
  },
  {
    name: "writing review",
    open: async (page) => {
      await page.goto("/admin/#/review");
      await expect(page.getByRole("link", { name: "這個月的文章" })).toBeVisible();
    },
  },
  {
    name: "audit log",
    open: async (page) => {
      await page.goto("/admin/#/audit");
      await expect(page.locator(".audit-failed")).toBeVisible();
    },
  },
];

// Each test makes its own article, so they can share the CMS.
test.describe.configure({ mode: "parallel" });

for (const [device, width] of Object.entries(WIDTHS)) {
  for (const colorScheme of SCHEMES) {
    test.describe(`${device}, ${colorScheme}`, () => {
      test.use({ viewport: { width, height: 844 }, colorScheme });

      for (const { name, open } of PAGES) {
        test(`the ${name} page has no WCAG 2 A/AA violations`, async ({ page, context }) => {
          expect((await context.request.post("/api/session", { data: { password: PASSWORD } })).ok()).toBe(true);
          const created = await context.request.post("/api/articles", { data: ARTICLE });
          const { doc_id: docId } = (await created.json()) as { doc_id: string };
          await page.route(
            (url) => url.pathname in ANSWERS,
            (route) => route.fulfill({ json: ANSWERS[new URL(route.request().url()).pathname] }),
          );
          await open(page, docId);
          const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
          expect(violations.map((v) => ({ rule: v.id, targets: v.nodes.map((n) => n.target.join(" ")) }))).toEqual([]);
        });
      }
    });
  }
}
