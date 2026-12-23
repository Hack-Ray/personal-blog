import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { pickTheme } from "./theme.ts";

// The sample post that uses footnotes, callouts and a Mermaid diagram.
const POST = "posts/nextjs-static-export/";
const DIAGRAM = "從 Snapshot 到 GitHub Pages 的建置流程";

test("a footnote reference jumps to its note, and the note links back", async ({ page }) => {
  await page.goto(POST);
  await page.locator("sup.footnote-ref a").first().click();
  await expect(page).toHaveURL(/#fn_1$/);
  const note = page.locator("#fn_1");
  await expect(note).toBeInViewport();
  await expect(note).toContainText("也不能設定回應標頭");
  await expect(page.getByRole("heading", { name: "註腳" })).toBeVisible();
  await note.getByRole("link", { name: "回到註腳 1 的引用處" }).click();
  await expect(page).toHaveURL(/#fnref_1$/);
  await expect(page.locator("#fnref_1")).toBeInViewport();
});

test("a callout shows its label", async ({ page }) => {
  await page.goto(POST);
  const note = page.locator(".callout-note");
  await expect(note).toHaveAttribute("role", "note");
  await expect(note.locator(".callout-title")).toHaveText("注意");
  await expect(note).toContainText("靜態匯出不支援需要伺服器的功能");
  await expect(page.locator(".callout-warning > .callout-title")).toHaveText("警告");
});

test("a Mermaid diagram is an inline SVG image and the page loads no Mermaid script", async ({ page }) => {
  const scripts: string[] = [];
  page.on("response", async (r) => {
    if (r.request().resourceType() === "script") scripts.push(`${r.url()}\n${await r.text()}`);
  });
  await page.goto(POST);
  await page.waitForLoadState("networkidle");
  const diagram = page.getByRole("img", { name: DIAGRAM });
  await expect(diagram).toBeVisible();
  expect(await diagram.evaluate((el) => el.tagName)).toBe("svg");
  expect(await diagram.locator("text").count()).toBeGreaterThan(0);
  expect(scripts.length).toBeGreaterThan(0);
  expect(scripts.filter((s) => /mermaid/i.test(s))).toEqual([]);
});

for (const scheme of ["light", "dark"] as const) {
  test(`the diagram shows its ${scheme} variant for a ${scheme} system theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.goto(POST);
    await expect(page.locator(`.diagram-${scheme} svg`)).toBeVisible();
    await expect(page.locator(`.diagram-${scheme === "light" ? "dark" : "light"} svg`)).toBeHidden();
  });
}

test("the diagram follows the theme toggle over the system theme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto(POST);
  await pickTheme(page, "深色");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.locator(".diagram-dark svg")).toBeVisible();
  await expect(page.locator(".diagram-light svg")).toBeHidden();
  await page.emulateMedia({ colorScheme: "dark" });
  await pickTheme(page, "淺色");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.locator(".diagram-light svg")).toBeVisible();
  await expect(page.locator(".diagram-dark svg")).toBeHidden();
});

for (const theme of ["light", "dark"]) {
  test(`text in callouts, also nested ones, has enough contrast in the ${theme} theme`, async ({ page }) => {
    await page.addInitScript((t) => localStorage.setItem("theme", t), theme);
    await page.goto(POST);
    await expect(page.locator(".callout .callout a")).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).include(".callout").withRules(["color-contrast"]).analyze();
    expect(violations.flatMap((v) => v.nodes.map((n) => n.failureSummary))).toEqual([]);
  });
}

test("a long code block scrolls in a lower box until the reader opens it, and copies whole either way", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(POST);
  const block = page.locator(".code-block.long");
  const button = block.getByRole("button", { name: "展開全部（33 行）" });
  const height = async () => (await block.locator("pre").boundingBox())!.height;
  const folded = await height();
  await block.getByRole("button", { name: "複製程式碼" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("step 32");
  await button.click();
  expect(await height()).toBeGreaterThan(folded + 100);
  await block.getByRole("button", { name: "收合" }).click();
  expect(await height()).toBeCloseTo(folded, 0);
  await expect(button).toHaveAttribute("aria-expanded", "false");
  const last = block.locator(".line").last();
  await last.evaluate((line) => line.scrollIntoView({ block: "center", behavior: "instant" }));
  await expect(last).toBeInViewport();
});

test("marked lines reach across the code, and line numbers are not copied", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(POST);
  const block = page.locator(".code-block", { hasText: "next.config.ts" });
  await expect(block.locator(".marked")).toHaveCount(3);
  const [line, pre] = [(await block.locator(".marked").first().boundingBox())!, (await block.locator("pre").boundingBox())!];
  expect(line.width).toBeGreaterThanOrEqual(pre.width - 1);
  await block.getByRole("button", { name: "複製程式碼" }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^import type .*\n\nconst config/);
});

test("an empty marked line is as high as the others, also in a language without highlighting", async ({ page }) => {
  await page.goto(POST);
  const heights = await page.locator(".code-block .marked:not(:has(span:not(:empty)))").evaluateAll((lines) => lines.map((l) => l.getBoundingClientRect().height));
  expect(heights).toHaveLength(2);
  const text = (await page.locator(".code-block .marked").first().boundingBox())!.height;
  for (const height of heights) expect(height).toBeCloseTo(text, 0);
});

test("without scripts a long code block is shown whole, with no buttons", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(POST);
  await expect(page.locator(".unfold-code")).toBeHidden();
  await expect(page.locator(".code-block.long pre")).toHaveCSS("max-height", "none");
  await context.close();
});

test("a diagram opens larger in a dialog, by mouse and keyboard, in the active theme", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(POST);
  const diagram = page.getByRole("button", { name: `放大圖表：${DIAGRAM}` });
  const small = (await diagram.locator("svg:visible").boundingBox())!.width;
  const dialog = page.locator("dialog.image-zoom");
  await diagram.click();
  await expect(dialog.locator("svg")).toBeVisible();
  await expect(dialog.locator("svg")).toHaveAttribute("id", /-dark/);
  expect((await dialog.locator("svg").boundingBox())!.width).toBeGreaterThan(small);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await diagram.focus();
  await page.keyboard.press("Enter");
  await expect(dialog).toBeVisible();
});

test("the contents button of narrow windows is left off paper", async ({ page }) => {
  await page.setViewportSize({ width: 794, height: 1123 }); // A4
  await page.goto("posts/01K7M4Y7P65BDCF8AHRTQY7ZQF/");
  await expect(page.locator(".toc-toggle")).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".toc-toggle")).toBeHidden();
});

test("on paper the article stands alone: light, with whole code and link addresses", async ({ page }) => {
  await page.emulateMedia({ media: "print", colorScheme: "dark" });
  await page.goto(POST);
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(255, 255, 255)");
  for (const hidden of ["header nav", "footer", ".unfold-code", ".copy-code", ".diagram-dark"]) await expect(page.locator(hidden).first()).toBeHidden();
  await expect(page.locator(".diagram-light")).toBeVisible();
  await expect(page.locator(".code-block.long pre")).toHaveCSS("max-height", "none");
  const after = await page.locator(".article-body a.external").first().evaluate((a) => getComputedStyle(a, "::after").content);
  expect(after).toContain("https://");
});
