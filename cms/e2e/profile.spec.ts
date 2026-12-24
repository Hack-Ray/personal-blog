import { expect, test } from "@playwright/test";
import { PASSWORD } from "./instance.ts";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test("a project's cover is uploaded, kept after a reload, and removed", async ({ page, context }) => {
  expect((await context.request.post("/api/session", { data: { password: PASSWORD } })).ok()).toBe(true);
  await page.goto("/admin/#/profile");
  const projects = page.getByRole("group", { name: "作品" });
  const save = page.getByRole("button", { name: "儲存" });
  await projects.getByRole("button", { name: "新增" }).click();
  await projects.getByLabel("名稱").fill("Blog");

  // Text typed while the image uploads stays.
  let finish = () => {};
  const held = new Promise<void>((resolve) => (finish = resolve));
  await page.route("**/api/images", async (route) => {
    await held;
    await route.continue();
  });
  await projects.getByLabel("封面圖").setInputFiles({ name: "shot.png", mimeType: "image/png", buffer: PNG });
  await expect(projects.getByRole("status")).toHaveText("封面圖上傳中…");
  await expect(projects.getByRole("button", { name: "移除", exact: true })).toBeDisabled();
  await projects.getByLabel("說明").fill("typed meanwhile");
  finish();
  const cover = projects.getByRole("img", { name: "封面圖預覽" });
  await expect(cover).toBeVisible();
  await expect(projects.getByLabel("說明")).toHaveValue("typed meanwhile");

  await save.click();
  await expect(page.getByText("已儲存")).toBeVisible();
  await page.reload();
  await expect(cover).toBeVisible();
  await projects.getByRole("button", { name: "移除封面圖" }).click();
  await save.click();
  await expect(page.getByText("已儲存")).toBeVisible();
  await page.reload();
  await expect(projects.getByLabel("名稱")).toHaveValue("Blog");
  await expect(cover).toBeHidden();
});

test("text typed while the profile is being saved stays, and can be saved next", async ({ page, context }) => {
  expect((await context.request.post("/api/session", { data: { password: PASSWORD } })).ok()).toBe(true);
  await page.goto("/admin/#/profile");
  const save = page.getByRole("button", { name: "儲存" });
  const name = page.getByLabel("名字", { exact: true });
  const headline = page.getByLabel("標語");
  await name.fill(" 先儲存的名字 ");

  let finish = () => {};
  const held = new Promise<void>((resolve) => (finish = resolve));
  await page.route("**/api/profile", async (route) => {
    await held;
    await route.continue();
  });
  await save.click();
  await headline.fill("儲存時打的標語");
  finish();
  await expect(page.getByText("尚未儲存")).toBeVisible();
  await expect(headline).toHaveValue("儲存時打的標語");
  await save.click();
  await expect(page.getByText("已儲存")).toBeVisible();
  await expect(name).toHaveValue("先儲存的名字");
  await page.reload();
  await expect(headline).toHaveValue("儲存時打的標語");
});
