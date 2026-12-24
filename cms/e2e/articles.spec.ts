import { type BrowserContext, type Page, expect, test } from "@playwright/test";
import { PASSWORD } from "./instance.ts";

const signIn = async (context: BrowserContext) => {
  expect((await context.request.post("/api/session", { data: { password: PASSWORD } })).ok()).toBe(true);
};
const markdown = (page: Page) => page.getByRole("textbox", { name: "Markdown" });
const status = (page: Page) => page.locator(".toolbar").getByRole("status");
const publish = (page: Page) => page.getByRole("button", { name: "發布", exact: true });

/** Creates a draft through the form and returns the editor's address. */
async function createDraft(page: Page, title: string): Promise<string> {
  await page.goto("/admin/#/new");
  await page.getByLabel("標題").fill(title);
  await page.getByLabel("Topic slug").fill("testing");
  await page.getByLabel("Topic 名稱").fill("Testing");
  await page.getByRole("button", { name: "建立草稿" }).click();
  await expect(page).toHaveURL(/#\/edit\/[0-9A-Z]{26}$/);
  await expect(markdown(page)).toBeVisible();
  return page.url();
}

test("a wrong password is refused and the right one opens the article list", async ({ page }) => {
  await page.goto("/admin/");
  await page.getByLabel("管理員密碼").fill("not the password");
  await page.getByRole("button", { name: "登入" }).click();
  await expect(page.getByText("密碼錯誤。")).toBeVisible();
  await page.getByLabel("管理員密碼").fill(PASSWORD);
  await page.getByRole("button", { name: "登入" }).click();
  await expect(page.getByRole("heading", { name: "登入 CMS" })).toBeHidden();
  await expect(page.getByRole("link", { name: "新增文章" })).toBeVisible();
});

test("an article is created, saved by itself, and published twice", async ({ page, context }) => {
  await signIn(context);
  const url = await createDraft(page, "第一篇測試文章");

  await markdown(page).fill("## 小節\n\n第一版內文");
  await expect(page.locator(".preview").getByRole("heading", { name: "小節" })).toBeVisible();
  await expect(status(page)).toHaveText("尚未儲存");
  await expect(status(page)).toHaveText("已儲存");
  await page.reload();
  await expect(markdown(page)).toHaveValue("## 小節\n\n第一版內文");

  page.on("dialog", (dialog) => dialog.accept()); // a publish check may ask to confirm
  await publish(page).click();
  await expect(page.getByText("已發布第 1 版")).toBeVisible();
  await expect(page.getByText("有還沒發布的修改")).toBeHidden();
  await markdown(page).fill("## 小節\n\n第二版內文");
  await expect(page.getByText("有還沒發布的修改（內文），目前發布的是第 1 版。")).toBeVisible();
  await page.getByRole("button", { name: "內文差異" }).click();
  const diff = page.getByRole("region", { name: "和已發布的第 1 版的內文差異" });
  await expect(diff.locator("del")).toHaveText("- 第一版內文");
  await expect(diff.locator("ins")).toHaveText("+ 第二版內文");
  // Publishing right after typing sends the text on the screen, without waiting for Auto Save.
  await publish(page).click();
  await expect(page.getByText("已發布第 2 版")).toBeVisible();
  await expect(page.getByText("有還沒發布的修改")).toBeHidden();
  await expect(diff).toBeHidden();
  await page.reload();
  await expect(markdown(page)).toHaveValue("## 小節\n\n第二版內文");

  await page.getByRole("link", { name: "← 文章列表" }).click();
  const row = page.getByRole("row").filter({ has: page.locator(`a[href="${new URL(url).hash}"]`) });
  await expect(row).toContainText("第一篇測試文章");
  await expect(row).toContainText("已發布");

  await page.getByLabel("搜尋標題").fill("測試 第一");
  await page.getByLabel("狀態").selectOption("草稿");
  await expect(page.getByText("沒有符合篩選的文章。")).toBeVisible();
  await page.getByLabel("狀態").selectOption("已發布");
  await row.getByRole("link").click();
  await page.getByRole("link", { name: "← 文章列表" }).click();
  await expect(page.getByLabel("搜尋標題")).toHaveValue("測試 第一");
  await expect(row).toBeVisible();
  await page.getByRole("button", { name: "清除篩選" }).click();
  await expect(page.getByLabel("搜尋標題")).toHaveValue("");
  await expect(page.getByLabel("搜尋標題")).toBeFocused();
});

test("copying an article opens one new draft with the same content, and a failure is reported", async ({ page, context }) => {
  await signIn(context);
  const original = await createDraft(page, "要複製的文章");
  await markdown(page).fill("## 小節\n\n原文的內容");
  await page.getByLabel("摘要").fill("原文的摘要");
  await page.getByLabel("網址 slug").fill("copied-from");
  await page.getByLabel("網址 slug").blur();
  await expect(page.getByText("已儲存，公開網址：")).toBeVisible();
  await expect(status(page)).toHaveText("已儲存");
  page.on("dialog", (dialog) => dialog.accept());
  await publish(page).click();
  await expect(page.getByText("已發布第 1 版")).toBeVisible();
  await page.getByRole("link", { name: "← 文章列表" }).click();
  const row = page.getByRole("row").filter({ has: page.locator(`a[href="${new URL(original).hash}"]`) });

  await page.route("**/api/articles", (route) => (route.request().method() === "POST" ? route.fulfill({ status: 500, json: { detail: "建立失敗" } }) : route.fallback()));
  await row.getByRole("button", { name: "複製" }).click();
  await expect(page.locator(".banner")).toHaveText("建立失敗");
  await page.unroute("**/api/articles");

  await page.reload(); // without the banner, whose removal would move the row between the two clicks
  await row.getByRole("button", { name: "複製" }).dblclick();
  await expect(page).toHaveURL(/#\/edit\/[0-9A-Z]{26}$/);
  expect(page.url()).not.toBe(original);
  await expect(page.getByLabel("標題")).toHaveValue("要複製的文章（複本）");
  await expect(markdown(page)).toHaveValue("## 小節\n\n原文的內容");
  await expect(page.getByLabel("摘要")).toHaveValue("原文的摘要");
  await expect(page.getByLabel("網址 slug")).toHaveValue("");
  await expect(page.locator(".toolbar .state")).toHaveText("草稿");
  await page.getByRole("link", { name: "← 文章列表" }).click();
  await expect(page.getByRole("link", { name: "要複製的文章（複本）" })).toHaveCount(1);
  await expect(row).toContainText("已發布");
});

test("a template fills the new draft, and publishing warns while its hints are still there", async ({ page, context }) => {
  await signIn(context);
  await page.goto("/admin/#/new");
  await expect(page.getByLabel("範本").locator("option:checked")).toHaveText("空白");
  await page.getByLabel("標題").fill("用範本寫的文章");
  await page.getByLabel("Topic slug").fill("testing");
  await page.getByLabel("Topic 名稱").fill("Testing");
  await page.getByLabel("範本").selectOption("踩坑紀錄");
  await page.getByRole("button", { name: "建立草稿" }).click();
  await expect(page.locator(".preview").getByRole("heading")).toHaveText(["狀況", "環境", "原因", "解法", "學到的事"]);

  const messages: string[] = [];
  page.on("dialog", (dialog) => {
    messages.push(dialog.message());
    void dialog.dismiss();
  });
  await publish(page).click();
  await expect.poll(() => messages.at(-1)).toContain("內文還有 5 行範本的提示文字");
  await markdown(page).fill("## 狀況\n\n部署後連線逾時。");
  await publish(page).click();
  await expect.poll(() => messages.length).toBe(2);
  expect(messages[1]).not.toContain("範本");
});

test("the phone preview is as wide as an article on a 390px phone, and wide blocks scroll inside it", async ({ page, context }) => {
  await signIn(context);
  await createDraft(page, "手機寬度");
  const wide = "很寬的內容".repeat(30);
  await markdown(page).fill(
    `一段文字 https://example.com/${"a".repeat(200)}\n\n\`\`\`\n${wide}\n\`\`\`\n\n| ${"欄位名稱 |".repeat(12)}\n|${"---|".repeat(12)}\n|${"資料 |".repeat(12)}\n\n\`\`\`mermaid\nflowchart LR\n  ${"ABCDEFGHIJ".split("").map((n) => `${n}[${n} 很長的節點名稱]`).join(" --> ")}\n\`\`\``,
  );
  const preview = page.locator(".preview");
  const paragraph = preview.locator("p").first();
  const width = () => paragraph.evaluate((el) => el.getBoundingClientRect().width);
  const toggle = page.getByRole("button", { name: "手機寬度預覽" });
  await expect(preview.locator(".diagram-light svg")).toBeVisible({ timeout: 20_000 });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  expect(await width()).toBeGreaterThan(500);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  for (const viewport of [1280, 801, 420]) {
    await page.setViewportSize({ width: viewport, height: 800 });
    expect(await width(), `at ${viewport}px`).toBe(358);
    expect(await preview.evaluate((el) => el.scrollWidth - el.clientWidth), `at ${viewport}px`).toBe(0);
  }
  for (const block of ["pre", ".table-box"]) {
    const box = preview.locator(block).first();
    expect(await box.evaluate((el) => el.scrollWidth - el.clientWidth), block).toBeGreaterThan(0);
  }

  // The preview is phone sized without it.
  await page.setViewportSize({ width: 390, height: 800 });
  await page.getByRole("button", { name: "預覽", exact: true }).click();
  await expect(toggle).toBeHidden();
  expect(await preview.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);

  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(status(page)).toHaveText("已儲存");
  await page.getByRole("link", { name: "← 文章列表" }).click();
  await page.getByRole("link", { name: "手機寬度" }).click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
});

/** How far below the top edge of the preview a heading is. */
const previewTop = (page: Page, text: string) =>
  page.locator(".preview").evaluate((pane, wanted) => {
    const block = [...pane.querySelectorAll("h2")].find((el) => el.textContent === wanted)!;
    return Math.round(block.getBoundingClientRect().top - pane.getBoundingClientRect().top);
  }, text);

/** Sections whose Markdown and preview differ much in height, so that scrolling by proportion would miss. */
const SECTIONS = Array.from({ length: 12 }, (_, i) =>
  i % 2 ? `## 第 ${i} 節\n\n${"會折行的長段落。".repeat(60)}` : `## 第 ${i} 節\n\n${"- 項目\n".repeat(12)}\n\`\`\`js\nx\n\`\`\`\n\n${"\n".repeat(20)}`,
).join("\n\n");

/** Scrolls the Markdown to a share of the way down. */
const scrollMarkdownTo = (page: Page, share: number) =>
  markdown(page).evaluate((el, s) => {
    el.scrollTop = (el.scrollHeight - el.clientHeight) * s;
  }, share);

test("the Markdown and the preview scroll together, by section", async ({ page, context }) => {
  await signIn(context);
  await createDraft(page, "同步捲動");
  await markdown(page).fill(SECTIONS);
  const preview = page.locator(".preview");
  await expect(preview.getByRole("heading", { name: "第 11 節" })).toBeAttached();
  const scrolled = (el: Element) => el.scrollTop;

  // From the preview: bring a heading to its top, and the same heading's line is at the top of the Markdown.
  await preview.evaluate((pane) => {
    const heading = [...pane.querySelectorAll("h2")].find((el) => el.textContent === "第 7 節")!;
    pane.scrollTop += heading.getBoundingClientRect().top - pane.getBoundingClientRect().top;
  });
  await expect.poll(() => markdown(page).evaluate(scrolled)).toBeGreaterThan(0);
  const at = await markdown(page).evaluate(scrolled);

  // Back to the start, then the Markdown to that line: the preview shows the heading at its top again.
  await scrollMarkdownTo(page, 0);
  await expect.poll(() => preview.evaluate(scrolled)).toBe(0);
  await markdown(page).evaluate((el, y) => {
    el.scrollTop = y;
  }, at);
  await expect.poll(async () => Math.abs(await previewTop(page, "第 7 節"))).toBeLessThan(4);
  expect(await markdown(page).evaluate(scrolled)).toBe(at);

  await scrollMarkdownTo(page, 1);
  await expect.poll(() => preview.evaluate((el) => Math.round(el.scrollHeight - el.clientHeight - el.scrollTop))).toBe(0);
});

test("on a phone the status, the preview and publishing stay at the bottom of the screen", async ({ page, context }) => {
  await signIn(context);
  await page.setViewportSize({ width: 390, height: 800 });
  await createDraft(page, "手機操作列");
  await markdown(page).fill(SECTIONS);
  const preview = page.locator(".preview");
  const toggle = page.getByRole("button", { name: "預覽", exact: true });
  const inReach = async () => {
    for (const item of [status(page), page.getByText("草稿", { exact: true }), toggle, publish(page)]) await expect(item).toBeInViewport({ ratio: 1 });
  };
  await inReach();
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await inReach();
  await expect(preview).toBeHidden();

  await scrollMarkdownTo(page, 0.5);
  await expect.poll(() => preview.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  const place = await preview.evaluate((el) => el.scrollTop);
  await page.evaluate(() => scrollTo(0, 0));
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(preview).toBeInViewport({ ratio: 1 });
  await expect(markdown(page)).toBeHidden();
  await expect(page.getByRole("button", { name: "粗體" })).toBeHidden();
  expect(await preview.evaluate((el) => el.scrollTop)).toBe(place);
  await inReach();

  await toggle.click();
  await expect(markdown(page)).toBeInViewport({ ratio: 1 });
  await expect(preview).toBeHidden();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);

  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(toggle).toBeHidden();
  await expect(preview).toBeVisible();
  await expect(markdown(page)).toBeVisible();
});

/** Answers GET /api/session as if the session ended in `minutes`; null for a session that has ended. */
async function endSessionIn(page: Page, minutes: number | null, method = "password") {
  await page.unroute("**/api/session");
  await page.route("**/api/session", (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const expires_at = minutes === null ? null : new Date(Date.now() + minutes * 60_000).toISOString();
    return route.fulfill({ json: { signed_in: minutes !== null, method, expires_at } });
  });
}

test("the editor warns before the session ends, and signing in again there clears the warning", async ({ page, context }) => {
  await signIn(context);
  await page.clock.install();
  await createDraft(page, "登入快過期");
  await expect(page.getByText("登入將在")).toBeHidden(); // three days left
  await markdown(page).fill("很長的內容\n\n".repeat(200));
  await expect(status(page)).toHaveText("已儲存");

  await endSessionIn(page, 32);
  await page.reload();
  await expect(markdown(page)).toBeVisible();
  const notice = page.getByText(/^登入將在 \d\d:\d\d 過期/);
  await expect(notice).toBeHidden();
  await page.clock.fastForward("03:00");
  await expect(notice).toBeInViewport({ ratio: 1 });
  await expect(publish(page)).toBeInViewport({ ratio: 1 });

  // Signed in again in another tab.
  await endSessionIn(page, 4000);
  await page.clock.fastForward("01:00");
  await expect(notice).toBeHidden();

  await endSessionIn(page, 20);
  await page.reload();
  const renew = page.getByRole("button", { name: "現在重新登入" });
  await renew.click();
  await page.getByRole("button", { name: "取消" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(renew).toBeFocused();
  await markdown(page).fill("改到一半");
  await renew.click();
  await page.getByLabel("管理員密碼").fill(PASSWORD);
  await endSessionIn(page, 4000);
  await page.getByRole("button", { name: "登入", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(notice).toBeHidden();
  await expect(markdown(page)).toHaveValue("改到一半");
  await expect(status(page)).toHaveText("已儲存");
});

test("a session that ends during the warning asks for the password and keeps the unsaved text", async ({ page, context }) => {
  await signIn(context);
  await page.clock.install();
  await createDraft(page, "登入過期");
  await endSessionIn(page, 1);
  await page.reload();
  await expect(page.getByText("登入將在")).toBeVisible();

  await page.route("**/api/session", (route) => route.abort());
  await page.clock.fastForward("01:00");
  await expect(page.getByText("登入將在")).toBeVisible(); // offline is not signed out
  await page.unroute("**/api/session");

  await context.clearCookies();
  await page.clock.fastForward("01:00");
  await expect(page.getByRole("dialog", { name: "登入 CMS" })).toBeVisible();
  await expect(page.getByRole("button", { name: "取消" })).toBeHidden();
  await page.getByLabel("管理員密碼").fill(PASSWORD);
  await page.getByRole("button", { name: "登入", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeHidden();

  await context.clearCookies();
  await markdown(page).fill("過期時還沒存的內容");
  await expect(page.getByRole("dialog", { name: "登入 CMS" })).toBeVisible();
  await page.getByLabel("管理員密碼").fill(PASSWORD);
  await page.getByRole("button", { name: "登入", exact: true }).click();
  await expect(status(page)).toHaveText("已儲存");
  await page.reload();
  await expect(markdown(page)).toHaveValue("過期時還沒存的內容");
});

test("behind Cloudflare Access the warning says to reload and sign in again after the session ends", async ({ page, context }) => {
  await signIn(context);
  await endSessionIn(page, 10, "cloudflare");
  await page.goto("/admin/");
  await expect(page.getByText(/^登入將在 \d\d:\d\d 過期。已儲存的修改會保留，請在那之後重新載入頁面並再次登入。$/)).toBeVisible();
  await expect(page.getByRole("button", { name: "現在重新登入" })).toBeHidden();
});

test("the list says how long ago the last new article came out, once that is 30 days", async ({ page, context }) => {
  await signIn(context);
  await createDraft(page, "列表裡的草稿");
  let days = 29.5;
  await page.route("**/api/articles", async (route) => {
    const [article] = await (await route.fetch()).json();
    const first_published_at = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
    await route.fulfill({
      json: [
        { ...article, doc_id: "1", title: "上一篇", state: "published", first_published_at },
        { ...article, doc_id: "2", title: "寫到一半", state: "draft", first_published_at: null },
      ],
    });
  });
  await page.goto("/admin/#/");
  const reminder = page.getByText("距離上次發布新文章已");
  await expect(page.getByRole("link", { name: "上一篇" })).toBeVisible();
  await expect(reminder).toBeHidden();
  days = 41.5;
  await page.reload();
  await expect(reminder).toHaveText("距離上次發布新文章已 41 天，還有 1 篇草稿等著完成。");
  await page.getByLabel("狀態").selectOption("已發布"); // a filter does not change it
  await expect(reminder).toContainText("1 篇草稿");
  await page.getByRole("tab", { name: "待刪除區" }).click();
  await expect(reminder).toBeHidden();
  await page.unrouteAll({ behavior: "wait" }); // changing tabs asks for the list again
});

test("a snapshot shows what restoring it would change", async ({ page, context }) => {
  await signIn(context);
  await createDraft(page, "快照差異");
  await markdown(page).fill("第一段\n\n原本的句子");
  await expect(status(page)).toHaveText("已儲存");
  await markdown(page).fill("第一段\n\n改過的句子");
  await expect(status(page)).toHaveText("尚未儲存");
  await expect(status(page)).toHaveText("已儲存");
  await page.getByRole("button", { name: "快照", exact: true }).click();
  const panel = page.getByRole("complementary", { name: "草稿快照" });
  await panel.getByRole("listitem").first().getByRole("button").click();
  await expect(panel.locator("del")).toHaveText("- 改過的句子");
  await expect(panel.locator("ins")).toHaveText("+ 原本的句子");
  await markdown(page).fill("第一段\n\n原本的句子");
  await expect(panel.getByText("和目前的內容相同。")).toBeVisible();
  await expect(panel.getByRole("button", { name: "還原這個快照" })).toBeDisabled();
  await markdown(page).fill("第一段\n\n又改了");
  page.on("dialog", (dialog) => dialog.accept());
  await panel.getByRole("button", { name: "還原這個快照" }).click();
  await expect(markdown(page)).toHaveValue("第一段\n\n原本的句子");
});

test("a double click publishes once, and a refused publish says why and keeps the text", async ({ page, context }) => {
  await signIn(context);
  const url = await createDraft(page, "連按發布");
  page.on("dialog", (dialog) => dialog.accept());
  await markdown(page).fill("第一版");
  await publish(page).dblclick();
  await expect(page.getByText("已發布第 1 版")).toBeVisible();
  await expect(status(page)).toHaveText("已儲存");

  await page.route("**/publish", (route) => route.fulfill({ status: 422, json: { detail: "images not found" } }));
  await markdown(page).fill("第二版");
  await publish(page).click();
  await expect(page.getByText("發布失敗，或沒有收到結果：images not found")).toBeVisible();
  await expect(page.getByText("已發布第 1 版")).toBeHidden();
  await expect(status(page)).toHaveText("已儲存");
  const doc = `/api/articles/${url.split("/").at(-1)}`;
  expect((await (await context.request.get(`${doc}/draft`)).json()).markdown).toBe("第二版");
  expect((await (await context.request.get(`${doc}/published`)).json()).version).toBe(1);
});

test("on a phone a publish that fails says so on the screen, and a long save error leaves room for the text", async ({ page, context }) => {
  await signIn(context);
  await page.setViewportSize({ width: 320, height: 640 });
  await createDraft(page, "手機發布失敗");
  page.on("dialog", (dialog) => dialog.accept());
  await page.route("**/publish", (route) => route.fulfill({ status: 422, json: { detail: "images not found" } }));
  await markdown(page).fill("內文");
  await expect(status(page)).toHaveText("已儲存");
  await markdown(page).scrollIntoViewIfNeeded();
  await publish(page).click();
  await expect(page.getByText("發布失敗，或沒有收到結果：images not found")).toBeInViewport();

  await page.route("**/draft", (route) => route.fulfill({ status: 422, json: { detail: "很長的錯誤 ".repeat(100) } }));
  await markdown(page).fill("改過的內文");
  await expect(status(page)).toContainText("很長的錯誤");
  expect((await page.locator(".editor-actions").boundingBox())!.height).toBeLessThan(160);
});

test("another article's address opens that article, also when the first one answers late", async ({ page, context }) => {
  await signIn(context);
  const first = await createDraft(page, "先開的文章");
  const second = await createDraft(page, "後開的文章");
  await page.goto("/admin/#/edit/00000000000000000000000000");
  await expect(page.getByText("HTTP 404").or(page.getByText("not found"))).toBeVisible();
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(`**/${first.split("/").at(-1)}/draft`, async (route) => {
    await held;
    await route.continue();
  });
  await page.goto(first);
  await page.goto(second);
  await expect(page.getByLabel("標題")).toHaveValue("後開的文章");
  const late = page.waitForResponse((r) => r.url().includes(first.split("/").at(-1)!));
  release();
  await (await late).finished();
  await page.waitForTimeout(200);
  await expect(page.getByLabel("標題")).toHaveValue("後開的文章");
});

test("snapshots that cannot be read are not shown as none", async ({ page, context }) => {
  await signIn(context);
  await createDraft(page, "讀不到快照");
  await page.route("**/snapshots", (route) => route.fulfill({ status: 500, json: { detail: "the CMS failed" } }));
  await page.getByRole("button", { name: "快照", exact: true }).click();
  await expect(page.getByText("無法讀取快照：the CMS failed")).toBeVisible();
});

test("an answer about the published version from before a publish is ignored", async ({ page, context }) => {
  await signIn(context);
  await createDraft(page, "回應順序");
  page.on("dialog", (dialog) => dialog.accept());
  await markdown(page).fill("第一版");
  await publish(page).click();
  await expect(page.getByText("已發布第 1 版")).toBeVisible();

  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/published", async (route) => {
    const response = await route.fetch();
    await held;
    await route.fulfill({ response });
  }, { times: 1 });
  await page.reload();
  await markdown(page).fill("第二版");
  const reloaded = page.waitForResponse((r) => r.url().endsWith("/published"));
  await publish(page).click();
  await expect(page.getByText("已發布第 2 版")).toBeVisible();
  await reloaded;
  const late = page.waitForResponse((r) => r.url().endsWith("/published"));
  release();
  await (await late).finished();
  await markdown(page).fill("第三版");
  await expect(page.getByText("有還沒發布的修改（內文），目前發布的是第 2 版。")).toBeVisible();
});

test("an edit in a second tab is not overwritten: the first tab stops saving until it reloads", async ({ page, context }) => {
  await signIn(context);
  const url = await createDraft(page, "兩個分頁");
  const other = await context.newPage();
  await other.goto(url);
  await markdown(other).fill("另一個分頁的內容");
  await expect(status(other)).toHaveText("已儲存");

  const refused = page.waitForResponse((r) => r.status() === 409);
  await markdown(page).fill("這個分頁的內容");
  await refused;
  await expect(status(page)).toHaveText("草稿已在其他地方被修改");
  await expect(publish(page)).toBeDisabled();
  await expect(markdown(page)).toHaveValue("這個分頁的內容");
  await other.reload();
  await expect(markdown(other)).toHaveValue("另一個分頁的內容");

  page.on("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "捨棄修改並重新載入" }).click();
  await expect(markdown(page)).toHaveValue("另一個分頁的內容");
  await markdown(page).fill("重新載入後的內容");
  await expect(status(page)).toHaveText("已儲存");
  await page.reload();
  await expect(markdown(page)).toHaveValue("重新載入後的內容");
});

test("an uploaded image asks for its alternative text, and the button leads to where to type it", async ({ page, context }) => {
  await signIn(context);
  await createDraft(page, "有圖片的文章");
  await markdown(page).fill(`${"前面的段落\n\n".repeat(80)}![有說明](https://example.com/a.png)\n\n`);
  const reminder = page.getByText("1 張圖片沒有替代文字");
  await expect(reminder).toBeHidden();
  const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  await page.getByLabel("選擇圖片").setInputFiles({ name: "a.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await expect(reminder).toBeVisible();
  await markdown(page).evaluate((el: HTMLTextAreaElement) => {
    el.setSelectionRange(0, 0);
    el.scrollTop = 0;
  });
  await page.getByRole("button", { name: "去填寫" }).click();
  await expect(markdown(page)).toBeFocused();
  expect(await markdown(page).evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  await page.keyboard.type("架構圖");
  await expect(markdown(page)).toHaveValue(/!\[架構圖\]\(images\/[^)]+\)/);
  await expect(reminder).toBeHidden();

  // The caret is still inside the first image: more images go after it, in order, and typing goes on in place.
  const image = (name: string) => ({ name, mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await page.getByLabel("選擇圖片").setInputFiles([image("b.png"), image("c.png")]);
  await expect(page.getByText("2 張圖片沒有替代文字")).toBeVisible();
  await markdown(page).focus();
  await page.keyboard.type("說明");
  await expect(markdown(page)).toHaveValue(/!\[架構圖說明\]\(images\/[^)]+\)\n!\[\]\(images\/[^)]+\)\n!\[\]\(images\/[^)]+\)\n/);
  await expect(status(page)).toHaveText("已儲存");
});

test("publishing warns about links to articles readers cannot open", async ({ page, context }) => {
  await signIn(context);
  const target = (await createDraft(page, "還沒發布的文章")).split("/").at(-1)!;
  await createDraft(page, "有站內連結的文章");
  await markdown(page).fill(`[草稿](/posts/${target}/) [打錯](/posts/typo/)`);
  const messages: string[] = [];
  page.on("dialog", (dialog) => {
    messages.push(dialog.message());
    void dialog.accept();
  });
  await publish(page).click();
  await expect(page.getByText("已發布第 1 版")).toBeVisible();
  expect(messages).toHaveLength(1);
  expect(messages[0]).toContain(`站內連結 /posts/${target}/ 的文章還沒發布`);
  expect(messages[0]).toContain("站內連結 /posts/typo/ 找不到對應的文章");
});

test("the format buttons and shortcuts edit the Markdown, and undo takes the edit back", async ({ page, context }) => {
  await signIn(context);
  await createDraft(page, "格式工具列");
  const editor = markdown(page);
  await editor.fill("這是重點");
  await editor.evaluate((el: HTMLTextAreaElement) => el.setSelectionRange(2, 4));
  await page.getByRole("button", { name: "粗體" }).click();
  await expect(editor).toHaveValue("這是**重點**");
  await expect(page.locator(".preview strong")).toHaveText("重點");
  await expect(editor).toBeFocused();
  await editor.press("ControlOrMeta+z");
  await expect(editor).toHaveValue("這是重點");

  await editor.press("End");
  await editor.press("ControlOrMeta+k");
  await page.keyboard.type("文件");
  await expect(editor).toHaveValue("這是重點[文件]()");
  await editor.press("End");
  await editor.press("ControlOrMeta+b");
  await editor.press("ControlOrMeta+b");
  await expect(editor).toHaveValue("這是重點[文件]()");
  await editor.press("ControlOrMeta+b");
  await page.keyboard.type("粗");
  await editor.press("ControlOrMeta+b");
  await page.keyboard.type("細");
  await expect(editor).toHaveValue("這是重點[文件]()**粗**細");
  await page.getByRole("button", { name: "提示框" }).click();
  await expect(page.locator(".preview .callout-note")).toContainText("這是重點");
  await expect(status(page)).toHaveText("已儲存");
  await page.reload();
  await expect(editor).toHaveValue("> [!NOTE]\n> 這是重點[文件]()**粗**細");
});
