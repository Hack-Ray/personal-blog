import type { Page } from "@playwright/test";

/** Picks a colour mode in the header's menu, by its label. */
export async function pickTheme(page: Page, label: "跟隨系統" | "淺色" | "深色"): Promise<void> {
  await page.locator(".theme-toggle").click();
  await page.getByRole("group", { name: "色彩模式" }).getByRole("button", { name: label }).click();
}
