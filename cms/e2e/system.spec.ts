import { type BrowserContext, expect, test } from "@playwright/test";
import { PASSWORD } from "./instance.ts";

const signIn = async (context: BrowserContext) => {
  expect((await context.request.post("/api/session", { data: { password: PASSWORD } })).ok()).toBe(true);
};
const article = (title: string) => ({ title, topic: { slug: "testing", name: "Testing" }, markdown: "內文" });

test("the article list shows the system status and leads to the audit log", async ({ page, context }) => {
  await signIn(context);
  const title = `稽核測試 ${crypto.randomUUID()}`;
  const created = await context.request.post("/api/articles", { data: article(title) });
  const { doc_id } = await created.json();
  await context.request.put(`/api/articles/${doc_id}/draft`, { data: { ...article(title), base_revision: 1 } });
  await context.request.put(`/api/articles/${doc_id}/draft`, { data: { ...article(title), base_revision: 1 } });

  await page.goto("/admin/");
  const status = page.getByRole("region", { name: "系統概況" });
  await expect(status).toContainText("上次備份：");
  await expect(status).toContainText("上次成功更新網站：還沒有");
  await expect(status).toContainText("GitHub 憑證：未設定");
  await status.getByRole("link", { name: "操作紀錄" }).click();

  const row = (action: string) => page.getByRole("row").filter({ hasText: action });
  await expect(row("新增文章").first()).toContainText("成功");
  await expect(row(`儲存草稿：${title}`).filter({ hasText: "成功" })).toBeVisible();
  await expect(row(`儲存草稿：${title}`).filter({ hasText: "衝突，沒有寫入（409）" })).toBeVisible();

  // The real log merges only requests in a row, and tests running at the same time send their own in between.
  await page.route("**/api/audit", async (route) => {
    const audit = await (await route.fetch()).json();
    const entries = audit.entries.map((entry: object) => ({ ...entry, count: 2 }));
    await route.fulfill({ json: { ...audit, entries } });
  });
  await page.reload();
  await expect(row(`儲存草稿：${title}（2 次）`).filter({ hasText: "成功" })).toBeVisible();
});

test("the writing review lists this month's new article and steps to an earlier month", async ({ page, context }) => {
  await signIn(context);
  const { doc_id } = await (await context.request.post("/api/articles", { data: article("回顧測試") })).json();
  expect((await context.request.post(`/api/articles/${doc_id}/publish`, { data: { ...article("回顧測試"), base_revision: 1 } })).ok()).toBe(true);

  await page.goto("/admin/#/analytics");
  await page.getByRole("link", { name: "寫作回顧" }).click();
  await expect(page.getByRole("link", { name: "回顧測試" })).toBeVisible();
  await expect(page.getByRole("button", { name: "下一期" })).toBeDisabled();
  await page.getByRole("button", { name: "上一期" }).click();
  await expect(page.getByText("沒有發布新文章。")).toBeVisible();
  await expect(page.getByRole("link", { name: "回顧測試" })).toBeHidden();
  await page.getByRole("button", { name: "每季" }).click();
  await expect(page.getByRole("status")).toContainText("季");
  await expect(page.getByRole("link", { name: "回顧測試" })).toBeVisible();
});
