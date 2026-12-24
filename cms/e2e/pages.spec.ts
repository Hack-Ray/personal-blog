import { type BrowserContext, type Page, expect, test } from "@playwright/test";
import type { AnalyticsReport, Infrastructure, SourceStatus } from "../src/api.ts";
import { PASSWORD } from "./instance.ts";

const signIn = async (context: BrowserContext) => {
  expect((await context.request.post("/api/session", { data: { password: PASSWORD } })).ok()).toBe(true);
};
const createArticle = async (context: BrowserContext, title: string): Promise<string> => {
  const res = await context.request.post("/api/articles", { data: { title, topic: { slug: "testing", name: "Testing" }, markdown: "內文" } });
  return (await res.json()).doc_id;
};
/** Requests that match wait until the returned function is called. */
const hold = async (page: Page, method: string, url: string | RegExp): Promise<() => void> => {
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(url, async (route) => {
    if (route.request().method() !== method) return route.fallback();
    await held;
    await route.continue();
  });
  return release;
};
const countRequests = (page: Page, method: string, path: RegExp): (() => number) => {
  let count = 0;
  page.on("request", (r) => {
    if (r.method() === method && path.test(new URL(r.url()).pathname)) count += 1;
  });
  return () => count;
};

test("the article list shows the chosen tab's articles, also when the other tab's answer comes late", async ({ page, context }) => {
  await signIn(context);
  const title = `分頁 ${crypto.randomUUID()}`;
  await createArticle(context, title);
  const release = await hold(page, "GET", /\/api\/articles$/);
  await page.goto("/admin/");
  await expect(page.getByRole("tab", { name: "所有文章" })).toBeVisible();
  await expect(page.getByText("沒有文章。")).toBeHidden();
  await page.getByRole("tab", { name: "待刪除區" }).click();
  await expect(page.getByRole("columnheader", { name: "永久刪除日" })).toBeVisible();
  const late = page.waitForResponse((r) => r.url().endsWith("/api/articles"));
  release();
  await (await late).finished();
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await expect(page.getByRole("link", { name: title })).toBeHidden();
  await page.getByRole("tab", { name: "所有文章" }).click();
  await expect(page.getByRole("link", { name: title })).toBeVisible();
});

test("a double click deletes an article once and creates one draft", async ({ page, context }) => {
  await signIn(context);
  const title = `連按 ${crypto.randomUUID()}`;
  const otherTitle = `另一篇 ${crypto.randomUUID()}`;
  await createArticle(context, title);
  await createArticle(context, otherTitle);
  await page.goto("/admin/");
  const deletions = countRequests(page, "DELETE", /^\/api\/articles\//);
  const releaseDeletion = await hold(page, "DELETE", "**/api/articles/*");
  const row = page.getByRole("row").filter({ hasText: title });
  const other = page.getByRole("row").filter({ hasText: otherTitle });
  await row.getByRole("button", { name: "刪除" }).dblclick();
  await other.getByRole("button", { name: "刪除" }).click(); // another article does not wait for the first
  releaseDeletion();
  await expect(row).toBeHidden();
  await expect(other).toBeHidden();
  await expect(page.locator(".banner")).toBeHidden();
  expect(deletions()).toBe(2);

  const creations = countRequests(page, "POST", /^\/api\/articles$/);
  const releaseCreation = await hold(page, "POST", "**/api/articles");
  await page.goto("/admin/#/new");
  await page.getByLabel("Topic slug").fill("testing");
  await page.getByLabel("Topic 名稱").fill("Testing");
  await page.getByRole("button", { name: "建立草稿" }).dblclick({ force: true });
  releaseCreation();
  await expect(page).toHaveURL(/#\/edit\/[0-9A-Z]{26}$/);
  expect(creations()).toBe(1);
});

test("a double click deletes a category once", async ({ page, context }) => {
  await signIn(context);
  await page.route("**/api/taxa", (route) =>
    route.fulfill({ json: { topics: [], series: [], tags: [{ slug: "unused", name: "沒用到", articles: 0, in_use: false }] } }),
  );
  await page.route("**/api/taxa/tags/unused", (route) => route.fulfill({ status: 204 }));
  await page.goto("/admin/#/taxa");
  const deletions = countRequests(page, "DELETE", /^\/api\/taxa\//);
  await page.getByRole("button", { name: "刪除" }).dblclick();
  await expect(page.getByRole("button", { name: "刪除" })).toBeVisible();
  expect(deletions()).toBe(1);
});

test("a page that failed because the session had ended loads after signing in again", async ({ page, context }) => {
  await signIn(context);
  const docId = await createArticle(context, "重新登入後載入");
  await page.goto("/admin/");
  const signInAgain = async () => {
    await page.getByLabel("管理員密碼").fill(PASSWORD);
    await page.getByRole("button", { name: "登入", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
  };
  await page.waitForLoadState("networkidle"); // a late answer would open the sign-in before the click
  await context.clearCookies();
  await page.getByRole("link", { name: "分類管理" }).click();
  await signInAgain();
  await expect(page.getByRole("heading", { name: "Topic" })).toBeVisible();
  await expect(page.locator(".banner")).toBeHidden();

  // A failed action keeps what was typed and says that it failed.
  const name = page.getByLabel("testing 的名稱");
  await name.fill("打到一半的名稱");
  await context.clearCookies();
  await page.getByRole("row").filter({ has: name }).getByRole("button", { name: "改名" }).click();
  await signInAgain();
  await expect(name).toHaveValue("打到一半的名稱");
  await expect(page.locator(".banner")).toHaveText(["sign in required"]); // the list's own error goes once it has loaded

  for (const [hash, content] of [["", docId], ["images", "全部（"], ["releases", "還沒有發布紀錄。"], ["audit", "保留最近"], ["review", "發文數"], ["analytics", "Cloudflare 流量"]] as const) {
    await page.waitForLoadState("networkidle");
    await context.clearCookies();
    await page.evaluate((to) => (location.hash = to), `#/${hash}`);
    await signInAgain();
    await expect(hash ? page.getByText(content).first() : page.locator(`a[href="#/edit/${content}"]`)).toBeVisible();
    await expect(page.locator(".banner")).toBeHidden();
    await expect(page.getByText("讀不到")).toBeHidden();
  }

  for (const [hash, field] of [["profile", "網站名稱"], [`edit/${docId}`, "標題"]] as const) {
    await context.clearCookies();
    await page.evaluate((to) => (location.hash = to), `#/${hash}`);
    await signInAgain();
    await expect(page.getByLabel(field)).toBeVisible();
    await expect(page.locator(".banner")).toBeHidden();
  }
});

test("the release page clears a failed poll once the next one works, and says there are no releases only when it knows", async ({ page, context }) => {
  await signIn(context);
  const release = await hold(page, "POST", "**/api/releases/refresh");
  let failing = true;
  await page.route("**/api/release-jobs", (route) => (failing ? route.fulfill({ status: 502, json: {} }) : route.fulfill({ json: [] })));
  await page.goto("/admin/#/releases");
  await expect(page.locator(".banner")).toContainText("HTTP 502");
  await expect(page.getByText("還沒有發布紀錄。")).toBeHidden();
  failing = false;
  await expect(page.locator(".banner")).toBeHidden();
  release();
  await expect(page.getByText("還沒有發布紀錄。")).toBeVisible();
});

test("the analytics page keeps saying why an update failed, and leaves a gap where the CPU has no data", async ({ page, context }) => {
  await signIn(context);
  const DAYS = ["2026-11-30", "2026-12-01"] as const;
  const range = { start: DAYS[0], end: DAYS[1] };
  const source = (name: SourceStatus["source"]): SourceStatus => ({
    source: name, configured: false, synced_at: null, attempted_at: null, error: null, stale: false,
  });
  const totals = { clicks: 0, impressions: 0, ctr: null, position: null };
  const host = (day: string, cpu: number | null) => ({
    day, cpu_average: cpu, cpu_maximum: cpu, network_in: 1, network_out: 1, status_check_failures: 0,
  });
  await page.route("**/api/analytics?*", (route) =>
    route.fulfill({
      json: {
        ...range, sources: [source("cloudflare"), source("search_console")], traffic: [], search: [], top_queries: [], top_pages: [],
        traffic_totals: { requests: 0, page_views: 0, visitors: 0, bytes: 0, cache_hit_ratio: null }, search_totals: totals,
      } satisfies AnalyticsReport,
    }),
  );
  await page.route("**/api/infrastructure?*", (route) =>
    route.fulfill({
      json: {
        ...range, configured: true, fetched_at: null, error: null, instance_id: null, host: [host(DAYS[0], 4), host(DAYS[1], null)],
        bucket: null, bucket_bytes: null, bucket_objects: null, latest_backup: null,
      } satisfies Infrastructure,
    }),
  );
  await page.route("**/api/analytics/sync", (route) => route.fulfill({ status: 502, json: { detail: "同步失敗" } }));
  await page.goto("/admin/#/analytics");
  await page.getByRole("button", { name: "立即更新" }).click();
  await expect(page.getByRole("button", { name: "立即更新" })).toBeEnabled();
  await expect(page.locator(".banner")).toHaveText("同步失敗");

  await page.getByRole("img", { name: "平均與最高" }).focus();
  await expect(page.locator(".chart-tooltip")).toContainText("無資料");
});
