import { expect, type Page, test } from "@playwright/test";

// Notes in the margin, wide figures and links to a selected passage.
const NOTES_POST = "posts/nextjs-static-export/";
const IMAGE_POST = "posts/01K7M4Y7P65BDCF8AHRTQY7ZQF/";

const box = async (page: Page, selector: string) => (await page.locator(selector).first().boundingBox())!;
const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test("on a wide window each note is in the margin at its reference, without covering another", async ({ page }) => {
  await page.setViewportSize({ width: 1240, height: 800 });
  await page.goto(NOTES_POST);
  await expect(page.locator(".footnotes")).toHaveClass(/in-margin/);
  const [text, reference, first, second] = [await box(page, ".article-body"), await box(page, ".footnote-ref"), await box(page, "#fn_1"), await box(page, "#fn_2")];
  expect(first.x).toBeGreaterThan(text.x + text.width);
  expect(Math.abs(first.y - reference.y)).toBeLessThan(12);
  expect(second.y).toBeGreaterThan(first.y + first.height);
  expect(await overflow(page)).toBe(0);
});

test("a note moves below a wide figure and follows its reference when the text above grows", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto(NOTES_POST);
  await expect(page.locator(".footnotes")).toHaveClass(/in-margin/);
  const before = await box(page, "#fn_1");
  await page.getByRole("button", { name: /^展開全部/ }).click();
  await expect.poll(async () => (await box(page, "#fn_1")).y - (await box(page, ".footnote-ref")).y).toBeLessThan(12);
  expect((await box(page, "#fn_1")).height).toBe(before.height);
  await page.locator(".article-body > p:has(.footnote-ref)").evaluate((p) => p.insertAdjacentHTML("afterend", '<figure class="wide" style="height: 300px"></figure>'));
  await expect.poll(async () => (await box(page, "#fn_1")).y - (await box(page, ".wide")).y).toBeGreaterThan(300);
});

test("notes stay under the article on a narrow window, on paper and without scripts", async ({ page, browser }) => {
  const under = async (p: Page) => (await box(p, "#fn_1")).x < (await box(p, ".article-body")).x + 100;
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto(NOTES_POST);
  await expect(page.locator(".footnotes")).toHaveClass(/in-margin/);
  await page.emulateMedia({ media: "print" });
  expect(await under(page)).toBe(true);
  await page.emulateMedia({ media: "screen" });
  await page.setViewportSize({ width: 1239, height: 800 });
  await expect(page.locator(".footnotes")).not.toHaveClass(/in-margin/);
  expect(await under(page)).toBe(true);
  const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1400, height: 800 } });
  const plain = await context.newPage();
  await plain.goto(NOTES_POST);
  expect(await under(plain)).toBe(true);
  await context.close();
});

for (const [width, wide] of [[390, 358], [900, 836], [1240, 940], [1600, 940]] as const) {
  test(`a wide figure is ${wide}px wide in a ${width}px window, clear of the table of contents`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(IMAGE_POST);
    // What the build writes for ![…](… "wide").
    await page.locator(".article-body > figure:has(picture)").evaluate((f: HTMLElement) => {
      f.className = "wide";
      f.style.setProperty("--image-width", "1200px");
    });
    const figure = await box(page, ".article-body > .wide");
    expect(figure.width).toBeCloseTo(wide, 0);
    expect((await box(page, ".article-body > .wide img")).width).toBeCloseTo(wide, 0);
    expect(figure.x).toBeGreaterThanOrEqual(width >= 1240 ? (await box(page, ".toc")).x + 220 : 0);
    expect(figure.x + figure.width).toBeLessThanOrEqual(width);
    expect(await overflow(page)).toBe(0);
  });
}

test("selected text can be copied as a link that leads back to it", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1280, height: 500 });
  await page.goto(NOTES_POST);
  const button = page.getByRole("button", { name: "複製這段的連結" });
  await expect(button).toBeHidden();
  const text = page.locator(".article-body > p", { hasText: "GitHub Pages 只提供靜態檔案" });
  await text.scrollIntoViewIfNeeded();
  const line = (await text.boundingBox())!;
  await page.mouse.move(line.x + 1, line.y + 14);
  await page.mouse.down();
  await page.mouse.move(line.x + 200, line.y + 14, { steps: 4 });
  await page.mouse.up();
  await button.click();
  await expect(page.locator(".quote-link")).toHaveText("已複製");
  const url = await page.evaluate(() => navigator.clipboard.readText());
  expect(decodeURIComponent(url)).toMatch(/posts\/nextjs-static-export\/#:~:text=(.+-,)?GitHub Pages 只提供/);
  await page.mouse.click(5, 300);
  await expect(page.locator(".quote-link")).toBeHidden();

  // Chrome marks the passage and scrolls to it.
  const reader = await context.newPage();
  await reader.setViewportSize({ width: 1280, height: 500 });
  await reader.goto(url);
  await expect(reader.locator(".article-body > p", { hasText: "GitHub Pages 只提供靜態檔案" })).toBeInViewport();
});

test("a heading that the table of contents repeats is linked with the words before it", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  // Hidden in this window, but not in a wider one.
  await page.setViewportSize({ width: 1000, height: 800 });
  await page.goto(IMAGE_POST);
  await page.locator(".article-body h2", { hasText: "發布流程" }).evaluate((h) => getSelection()!.selectAllChildren(h));
  await page.getByRole("button", { name: "複製這段的連結" }).click();
  await expect(page.locator(".quote-link")).toHaveText("已複製");
  const fragment = decodeURIComponent((await page.evaluate(() => navigator.clipboard.readText())).split("#:~:text=")[1]!);
  expect(fragment).toMatch(/交給前端。-,發布流程$/);
});

test("a link to a note opens where the note is in the margin", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto(NOTES_POST);
  await page.locator(".footnotes.in-margin").waitFor({ state: "attached" });
  // Far above the end of the article, where the note was.
  await page.route(`**/${NOTES_POST}`, async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace('<section class="footnotes"', '<p style="height: 3000px"></p>$&') });
  });
  await page.goto("about:blank");
  await page.goto(`${NOTES_POST}#fn_1`);
  await expect(page.locator(".footnotes")).toHaveClass(/in-margin/);
  await expect(page.locator("#fn_1")).toBeInViewport();
});

test("a triple click on the last paragraph offers the link, which stays inside a narrow window", async ({ page }) => {
  await page.setViewportSize({ width: 500, height: 800 });
  await page.goto(IMAGE_POST);
  await page.locator(".article-body > p").last().click({ clickCount: 3, position: { x: 5, y: 10 } });
  await expect(page.locator(".quote-link")).toBeVisible();
  expect((await box(page, ".quote-link")).x).toBeGreaterThanOrEqual(0);
});

test("code, which has its own copy button, notes and text outside the article offer no link", async ({ page }) => {
  await page.goto(NOTES_POST);
  for (const selector of [".code-block code", "#fn_1", ".article-header h1, article h1"]) {
    await page.locator(selector).first().evaluate((el) => getSelection()!.selectAllChildren(el));
    await page.waitForTimeout(400);
    await expect(page.locator(".quote-link")).toBeHidden();
  }
});
