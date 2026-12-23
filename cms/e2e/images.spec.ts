import { type APIRequestContext, expect, test } from "@playwright/test";
import { PASSWORD } from "./instance.ts";

/** A 1×1 GIF of one colour, so each colour uploads as its own image. */
const gif = (red: number, green: number, blue: number) =>
  Buffer.from([...Buffer.from("GIF89a"), 1, 0, 1, 0, 0x80, 0, 0, red, green, blue, 0, 0, 0, 0x2c, 0, 0, 0, 0, 1, 0, 1, 0, 0, 2, 2, 0x44, 1, 0, 0x3b]);

async function upload(request: APIRequestContext, buffer: Buffer): Promise<string> {
  const response = await request.post("/api/images", { multipart: { file: { name: "x.gif", mimeType: "image/gif", buffer } } });
  expect(response.ok()).toBe(true);
  return (await response.json()).id;
}

test("the image page shows which article uses an image and which images are unused", async ({ page, context }) => {
  expect((await context.request.post("/api/session", { data: { password: PASSWORD } })).ok()).toBe(true);
  const used = await upload(context.request, gif(200, 30, 30));
  const unused = await upload(context.request, gif(30, 30, 200));
  const created = await context.request.post("/api/articles", {
    data: { title: "有圖片的文章", topic: { slug: "testing", name: "Testing" }, markdown: `![紅色](images/${used})` },
  });
  expect(created.ok()).toBe(true);
  const { doc_id } = await created.json();
  // Other tests share the database, so rows are found by their image.
  const row = (id: string) => page.getByRole("row").filter({ has: page.locator(`a[href="/api/images/${id}"]`) });

  await page.goto("/admin/#/");
  await page.getByRole("link", { name: "圖片管理" }).click();
  await expect(row(used).getByRole("link", { name: "有圖片的文章" })).toHaveAttribute("href", `#/edit/${doc_id}`);
  await expect(row(unused)).toContainText("未使用");
  await expect.poll(() => row(used).locator("img").evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1);

  await page.getByRole("button", { name: /^未使用/ }).click();
  await expect(row(unused)).toBeVisible();
  await expect(row(used)).toBeHidden();
});
