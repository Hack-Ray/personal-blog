import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import { pickTheme } from "./theme.ts";

// Runs against the build of sample-site-data.
const FASTAPI_POST = "posts/01K7M4Y7P65BDCF8AHRTQY7ZQF/";
// Has a Mermaid diagram, callouts and footnotes.
const SYNTAX_POST = "posts/nextjs-static-export/";

const profile = JSON.parse(readFileSync("sample-site-data/profile.json", "utf8"));

test("the home page shows the site name, its description and the latest posts heading", async ({ page }) => {
  await page.goto("");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(profile.site.title);
  await expect(page.locator(".site-intro")).toHaveText(profile.site.description);
  await expect(page.getByRole("heading", { level: 2, name: "最新文章" })).toBeVisible();
});

test("the home page's hero leads to the posts and the About page", async ({ page }) => {
  for (const [label, url] of [["看文章", /\/posts\/$/], ["關於我", /\/about\/$/]] as const) {
    await page.goto("");
    const hero = page.locator(".hero");
    await expect(hero.getByRole("heading", { level: 1 })).toHaveText(profile.site.title);
    await hero.getByRole("link", { name: label }).click();
    await expect(page).toHaveURL(url);
  }
});

test("an article opens with its topic, title, author linking to the About page, tags and chosen cover", async ({ page }) => {
  await page.goto(FASTAPI_POST);
  const header = page.locator(".article-header");
  const breadcrumb = header.getByRole("navigation", { name: "麵包屑" }).getByRole("link");
  await expect(breadcrumb).toHaveText(["首頁", "Backend"]);
  await expect(breadcrumb.last()).toHaveAttribute("href", "/personal-blog/topics/backend/");
  await expect(header.getByRole("heading", { level: 1 })).toHaveText("用 FastAPI 打造個人部落格的後端");
  const author = header.getByRole("link", { name: profile.name });
  await expect(author).toHaveAttribute("href", "/personal-blog/about/");
  await expect(author).toHaveAttribute("rel", "author");
  await expect(header.getByRole("link", { name: "#Python" })).toHaveAttribute("href", "/personal-blog/tags/python/");
  const [cover, column] = await Promise.all([header.locator(".article-cover").boundingBox(), page.locator(".article-body").boundingBox()]);
  expect(cover!.width).toBe(column!.width);
  // This article has no excerpt or cover image of its own choosing.
  await page.goto(SYNTAX_POST);
  await expect(header.locator(".article-subtitle, .article-cover")).toHaveCount(0);
});

test("an article ends with a card of who wrote it", async ({ page }) => {
  await page.goto(FASTAPI_POST);
  const card = page.getByRole("complementary", { name: "作者" });
  await expect(card).toContainText(profile.headline);
  await card.getByRole("link", { name: profile.name }).click();
  await expect(page).toHaveURL(/\/about\/$/);
});

test("the home page offers a series to start from, with its first article", async ({ page }) => {
  // Playwright scrolls and clicks within one frame; the card's slide moves the link in the next, and the click then misses it.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  const start = page.getByRole("region", { name: "從系列開始讀" });
  await expect(start.getByRole("listitem")).toContainText(["共 2 篇"]);
  await start.getByRole("listitem").first().getByRole("link").nth(1).click();
  const series = page.getByRole("navigation", { name: "系列：自建 CMS" });
  await expect(series).toContainText("第 1 篇，共 2 篇");
  await expect(series.getByRole("listitem")).toHaveCount(0);
  await series.getByText("第 1 篇").click();
  await expect(series.getByRole("listitem")).toHaveCount(2);
});

test("the older and newer article are cards side by side, and stacked on a phone", async ({ page }) => {
  await page.goto(FASTAPI_POST);
  const cards = page.locator(".post-nav a");
  await expect(cards).toHaveCount(2);
  const boxes = async () => [(await cards.nth(0).boundingBox())!, (await cards.nth(1).boundingBox())!] as const;
  const [older, newer] = await boxes();
  expect(newer.x).toBeGreaterThanOrEqual(older.x + older.width);
  expect(newer.width).toBeCloseTo(older.width, 0);
  await page.setViewportSize({ width: 390, height: 844 });
  const [above, below] = await boxes();
  expect(below.y).toBeGreaterThanOrEqual(above.y + above.height);
  expect(below.x).toBe(above.x);
});

test("related articles are cards that show a cover where the article has one", async ({ page }) => {
  await page.goto("posts/01K7R6F2M8KD4S9V1YCX3BNQWE/");
  const card = page.getByRole("region", { name: "相關文章" }).getByRole("link", { name: "用 FastAPI 打造個人部落格的後端" });
  const image = card.locator("img");
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  await card.click();
  await expect(page).toHaveURL(new RegExp(FASTAPI_POST));
});

test("profile links show the site's icon and keep their text as the name", async ({ page }) => {
  await page.goto("about/");
  for (const area of [page.locator(".links"), page.locator("footer")]) {
    const link = area.getByRole("link", { name: "GitHub", exact: true });
    await expect(link.locator("svg")).toBeVisible();
    await expect(link).toHaveText("GitHub");
  }
});

test("a reader can report a mistake in an article as a GitHub issue", async ({ page }) => {
  await page.goto(FASTAPI_POST);
  const url = new URL((await page.getByRole("link", { name: "到 GitHub 回報" }).getAttribute("href"))!);
  expect(url.origin + url.pathname).toBe("https://github.com/example/personal-blog/issues/new");
  expect(url.searchParams.get("body")).toContain("https://example.com/personal-blog/posts/");
});

test("pointing at the search box downloads the search metadata before it has the focus", async ({ page }) => {
  await page.goto("./");
  const metadata = page.waitForRequest(/\/search-metadata\.json$/);
  await page.getByRole("searchbox", { name: "搜尋文章" }).hover();
  await metadata;
  await expect(page.getByRole("searchbox", { name: "搜尋文章" })).not.toBeFocused();
});

test("Ctrl+K moves to the search box from anywhere on the page, which shows the shortcut while empty", async ({ page }) => {
  await page.goto(FASTAPI_POST);
  const box = page.getByRole("searchbox", { name: "搜尋文章" });
  const hint = page.locator(".search-shortcut");
  await expect(hint).toHaveText("Ctrl K");
  await expect(hint).toBeVisible();
  await page.evaluate(() => scrollTo(0, 600));
  await page.keyboard.press("Control+k");
  await expect(box).toBeFocused();
  await expect(hint).toBeHidden();
  await page.keyboard.type("API");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("Next"); // the earlier words were selected
  await expect(box).toHaveValue("Next");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await expect(hint).toBeHidden();
});

test("on a Mac ⌘+K moves to the search box, and Ctrl+K keeps its own meaning", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "platform", { value: "MacIntel" }));
  await page.goto(FASTAPI_POST);
  const box = page.getByRole("searchbox", { name: "搜尋文章" });
  await expect(page.locator(".search-shortcut")).toHaveText("⌘K");
  await page.keyboard.press("Control+k");
  await expect(box).not.toBeFocused();
  await page.keyboard.press("Meta+k");
  await expect(box).toBeFocused();
});

test("an article shows the author's excerpt under its title", async ({ page }) => {
  await page.goto("posts/01K7R6F2M8KD4S9V1YCX3BNQWE/");
  await expect(page.locator("h1 + .article-subtitle")).toHaveText("自建 CMS 系列的第一篇：先決定什麼不做。");
});

test("article text holds at most 40 full-width characters a line, and is 16px with 14px code on phones", async ({ page }) => {
  await page.goto(FASTAPI_POST);
  // The first paragraph is larger.
  const paragraph = page.locator(".article-body > p").nth(1);
  const size = (locator: typeof paragraph) => locator.evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  const charsPerLine = async () => (await paragraph.boundingBox())!.width / (await size(paragraph));
  for (const width of [390, 600, 720, 752, 768, 1280, 1920]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await charsPerLine(), `${width}px`).toBeLessThanOrEqual(40.01);
  }
  expect(await charsPerLine()).toBeGreaterThanOrEqual(36);
  await page.setViewportSize({ width: 390, height: 800 });
  expect(await size(paragraph)).toBe(16);
  expect(await size(page.locator(".article-body pre code").first())).toBe(14);
});

test("paragraphs are set looser than lists, and lists looser than code and headings", async ({ page }) => {
  await page.goto(FASTAPI_POST);
  const lineHeight = (selector: string) =>
    page.locator(selector).first().evaluate((e) => {
      const { fontSize, lineHeight } = getComputedStyle(e);
      return Math.round((parseFloat(lineHeight) / parseFloat(fontSize)) * 100) / 100;
    });
  expect(await lineHeight(".article-body > p")).toBe(1.8);
  expect(await lineHeight(".article-body li")).toBe(1.7);
  expect(await lineHeight(".article-body pre code")).toBe(1.6);
  expect(await lineHeight(".article-body h2")).toBe(1.3);
  expect(await lineHeight("h1")).toBe(1.3);
  await page.locator(".article-body").evaluate((e) => e.append(document.createElement("h4")));
  expect(await lineHeight(".article-body h4")).toBe(1.3);
});

test("an article's headings have more room above than below", async ({ page }) => {
  await page.goto(FASTAPI_POST);
  for (const level of ["h2", "h3"]) {
    const [above, below] = await page.locator(`.article-body > :not(h2) + ${level}`).first().evaluate((heading) => {
      const box = heading.getBoundingClientRect();
      return [box.top - heading.previousElementSibling!.getBoundingClientRect().bottom, heading.nextElementSibling!.getBoundingClientRect().top - box.bottom];
    });
    expect(above, level).toBeGreaterThan(below! * 1.5);
  }
});

test("Chinese next to Latin letters or digits gets a gap, except in code, diagrams and footnote numbers", async ({ page }) => {
  await page.goto(SYNTAX_POST);
  const widened = (selector: string) =>
    page.locator(selector).first().evaluate((parent) => {
      const probe = parent.appendChild(Object.assign(document.createElement("span"), { textContent: "中a文1" }));
      const width = () => probe.getBoundingClientRect().width;
      const used = width();
      probe.style.setProperty("text-autospace", "no-autospace");
      const plain = width();
      probe.remove();
      return used > plain;
    });
  expect(await widened(".article-body > p")).toBe(true);
  for (const selector of [".diagram", ".footnote-ref"]) expect(await widened(selector), selector).toBe(false);
  await page.goto(FASTAPI_POST);
  expect(await widened(".article-body pre code")).toBe(false);
});

test("a long identifier or URL in article text wraps instead of widening the page on phones", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(FASTAPI_POST);
  await page.locator(".article-body > p").first().evaluate((p) => {
    const code = document.createElement("code");
    code.textContent = "NEXT_PUBLIC_GISCUS_REPOSITORY_CATEGORY_IDENTIFIER";
    p.append(code, ` https://example.com/${"a".repeat(80)}`);
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
});

test("the About page keeps each period beside its role and shows projects as cards with tag chips", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("about/");
  const [job] = profile.experience;
  const role = page.getByText(job.role, { exact: true });
  const period = page.getByText(job.period, { exact: true });
  const [roleBox, periodBox] = [await role.boundingBox(), await period.boundingBox()];
  expect(Math.abs(roleBox!.y - periodBox!.y)).toBeLessThan(8);
  const [project] = profile.projects;
  const card = page.locator(".project-card").filter({ has: page.getByRole("heading", { level: 3, name: project.name }) });
  await expect(card).toContainText(project.description);
  await expect(card).toContainText(`挑戰與成果：${project.outcome}`);
  await expect(card.getByRole("link", { name: `${project.name} 的 Demo` })).toHaveAttribute("href", project.demo);
  await expect(card.getByRole("link", { name: `${project.name} 的原始碼` })).toHaveAttribute("href", project.source);
  await expect(card.locator(".tag-chip")).toHaveText(project.tags);
});

test("the About page says what the author is doing now, and since when", async ({ page }) => {
  await page.goto("about/#now");
  const now = page.locator("#now");
  await expect(now.getByRole("heading", { level: 2 })).toHaveText("最近在做的事");
  await expect(now.locator("p.meta")).toHaveText("更新於 2026年10月12日");
  await expect(now.locator(".article-body li")).toHaveCount(2);
  await expect(now).toBeInViewport();
});

test("a project card shows its cover beside the text, or above it on a phone, and opens the project from anywhere", async ({ page }) => {
  await page.goto("about/");
  const card = page.locator(".project-card").first();
  const [cover, title] = [card.locator(".project-cover"), card.getByRole("heading", { level: 3 })];
  await cover.scrollIntoViewIfNeeded();
  await expect.poll(() => cover.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  const boxes = async () => [(await cover.boundingBox())!, (await title.boundingBox())!] as const;
  const [wideCover, wideTitle] = await boxes();
  expect(wideCover.x).toBeGreaterThan(wideTitle.x + wideTitle.width - 1);
  await page.setViewportSize({ width: 390, height: 844 });
  const [phoneCover, phoneTitle] = await boxes();
  expect(phoneCover.y + phoneCover.height).toBeLessThanOrEqual(phoneTitle.y);

  await page.context().route("https://github.com/**", (route) => route.fulfill({ body: "" }));
  const opened = page.context().waitForEvent("page");
  const { x, y, width, height } = (await cover.boundingBox())!;
  await page.mouse.click(x + width / 2, y + height / 2);
  expect((await opened).url()).toBe(profile.projects[0].url);
});

test("the About page's experience is a timeline: a dot at each job and a line between them", async ({ page }) => {
  await page.goto("about/");
  const jobs = page.locator(".experience-list li");
  await expect(jobs).toHaveCount(profile.experience.length);
  const parts = await jobs.evaluateAll((items) => items.map((li) => ["::before", "::after"].map((p) => getComputedStyle(li, p).content !== "none")));
  expect(parts).toEqual([[true, true], [true, false]]);
});

test("the About page opens with a card of who the author is and how to reach them", async ({ page }) => {
  await page.goto("about/");
  const card = page.locator(".profile-card");
  await expect(card.getByRole("heading", { level: 1 })).toHaveText(profile.name);
  await expect(card).toContainText(profile.headline);
  await expect(card).toContainText(`所在地：${profile.location}`);
  await expect(card.getByRole("link")).toHaveText(profile.links.map((l: { label: string }) => l.label));
  const picture = card.locator("img");
  expect(await picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0);
  // A picture that is not square is cropped to the circle, not squeezed into an oval.
  await picture.evaluate(async (img: HTMLImageElement) => {
    img.src = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='320' height='200'/>";
    await img.decode();
  });
  const box = (await picture.boundingBox())!;
  expect([box.width, box.height]).toEqual([96, 96]);
});

test("the header search previews matches and opens the search page", async ({ page }) => {
  await page.goto("");
  const box = page.getByRole("searchbox", { name: "搜尋文章" }).first();
  await box.fill("FastAPI");
  const preview = page.locator(".search-preview");
  await expect(preview).toContainText("1 篇符合");
  await expect(preview.getByRole("link", { name: /用 FastAPI 打造/ })).toBeVisible();
  await box.press("Enter");
  await expect(page).toHaveURL(/\/search\/\?q=FastAPI/);
  await expect(page.locator("main")).toContainText("用 FastAPI 打造個人部落格的後端");
});

test("the arrow keys walk through the header search results, and Enter opens one", async ({ page }) => {
  await page.goto("");
  const box = page.getByRole("searchbox", { name: "搜尋文章" }).first();
  const preview = page.locator(".search-preview");
  await box.fill("FastAPI");
  await expect(preview).toContainText("1 篇符合");
  const result = preview.getByRole("link").first();
  // An input method picks characters with the arrows.
  await box.evaluate((el) => el.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true, isComposing: true })));
  await expect(box).toBeFocused();
  await box.press("ArrowDown");
  await expect(result).toBeFocused();
  const row = preview.locator("li").first();
  await expect(row).not.toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.keyboard.press("ArrowUp");
  await expect(box).toBeFocused();
  await expect(row).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Escape");
  await expect(preview).toBeHidden();
  await expect(box).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(preview).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(FASTAPI_POST));
});

test("a header search result opens its post when tapped", async ({ page }) => {
  await page.goto("");
  const box = page.getByRole("searchbox", { name: "搜尋文章" }).first();
  await box.fill("FastAPI");
  const preview = page.locator(".search-preview");
  // Safari doesn't focus a tapped link, so the box blurs with no relatedTarget before the click.
  await box.evaluate((el: HTMLInputElement) => el.blur());
  await preview.getByRole("link", { name: /用 FastAPI 打造/ }).click();
  await expect(page).toHaveURL(new RegExp(FASTAPI_POST));
});

test("an earlier URL of a post redirects to its slug URL", async ({ page }) => {
  await page.goto("posts/01K7P2B9X3QW8N5R7TZ4HJMVCD/");
  await expect(page).toHaveURL(/\/personal-blog\/posts\/nextjs-static-export\/$/);
  await expect(page.locator("h1")).toHaveText("Next.js Static Export 部署到 GitHub Pages");
});

test("a search result links to the post's slug URL", async ({ page }) => {
  await page.goto("search/?q=GitHub%20Pages");
  await page.getByRole("link", { name: "Next.js Static Export 部署到 GitHub Pages" }).click();
  await expect(page).toHaveURL(/\/posts\/nextjs-static-export\/$/);
});

test("the header search preview closes on a tap outside it", async ({ page }) => {
  await page.goto("");
  const box = page.getByRole("searchbox", { name: "搜尋文章" }).first();
  await box.fill("FastAPI");
  const preview = page.locator(".search-preview");
  await expect(preview).toBeVisible();
  await page.locator("main").click({ position: { x: 5, y: 5 } });
  await expect(preview).toBeHidden();
});

test("the theme menu picks a mode, which survives a reload", async ({ page }) => {
  await page.goto("");
  const html = page.locator("html");
  await expect(html).not.toHaveAttribute("data-theme");
  await pickTheme(page, "淺色");
  await expect(html).toHaveAttribute("data-theme", "light");
  await pickTheme(page, "深色");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await pickTheme(page, "跟隨系統");
  await expect(html).not.toHaveAttribute("data-theme");
});

test("the theme menu marks the current mode, and closes on Escape, a click outside or tabbing on", async ({ page }) => {
  await page.goto("");
  const toggle = page.locator(".theme-toggle");
  const options = page.getByRole("group", { name: "色彩模式" });
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(options.getByRole("button", { pressed: true })).toHaveText("跟隨系統");
  await page.keyboard.press("Tab");
  await expect(options.getByRole("button").first()).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(options).toBeHidden();
  await expect(toggle).toBeFocused();
  await toggle.click();
  await page.locator("main").click({ position: { x: 5, y: 300 } });
  await expect(options).toBeHidden();
  await toggle.click();
  for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
  await expect(options).toBeHidden();
});

test("the mobile browser bar colour follows the system scheme and a forced theme", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("");
  const metas = page.locator('meta[name="theme-color"]');
  const bar = () => page.evaluate(() => [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].find((m) => matchMedia(m.media).matches)?.content);
  await expect(metas).toHaveCount(2);
  await expect.poll(bar).toBe("#ffffff");
  await pickTheme(page, "深色");
  await expect.poll(bar).toBe("#12181b");
  await page.getByRole("banner").getByRole("link", { name: "文章" }).click();
  await expect(page).toHaveURL(/\/posts\/$/);
  await expect.poll(bar).toBe("#12181b");
  await page.reload();
  await expect.poll(bar).toBe("#12181b");
  await expect(metas).toHaveCount(3);
  await pickTheme(page, "跟隨系統");
  await expect.poll(bar).toBe("#ffffff");
  await expect(metas).toHaveCount(2);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect.poll(bar).toBe("#12181b");
});

test("code blocks copy their code", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(FASTAPI_POST);
  const copy = page.locator(".copy-code").first();
  // The button stays hidden until the page's script can make it work.
  await expect(copy).not.toHaveAttribute("hidden");
  await expect(page.locator(".code-bar").first()).toContainText("Python");
  await expect(copy).toHaveAccessibleName("複製程式碼");
  await expect(copy.locator(".check-icon")).toBeHidden();
  await copy.click();
  await expect(copy).toHaveAccessibleName("已複製");
  await expect(copy.locator(".check-icon")).toBeVisible();
  await expect(copy.locator(".copy-icon")).toBeHidden();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toMatch(/^from fastapi import FastAPI\n[\s\S]*app = FastAPI\(\)\s*$/);
  await expect(copy).toHaveAccessibleName("複製程式碼");
  await expect(copy.locator(".check-icon")).toBeHidden();
});

test("a code block's language stays in place when the script shows the copy button", async ({ page, browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const plain = await context.newPage();
  await plain.goto(FASTAPI_POST);
  await page.goto(FASTAPI_POST);
  await expect(page.locator(".copy-code").first()).toBeVisible();
  await expect(plain.locator(".copy-code").first()).toBeHidden();
  const x = async (p: typeof page) => (await p.locator(".code-bar > span").first().boundingBox())!.x;
  expect(await x(page)).toBe(await x(plain));
  await context.close();
});

test("a long language name is cut short instead of covering code, also when copying fails", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(FASTAPI_POST);
  await page.evaluate(() => (navigator.clipboard.writeText = () => Promise.reject(new Error("denied"))));
  const bar = page.locator(".code-bar").first();
  await bar.locator("> span").evaluate((e) => (e.textContent = "typescript:frontend/src/content/markdown.ts"));
  await bar.getByRole("button").click();
  await expect(bar.getByText("複製失敗")).toBeVisible();
  const row = (await bar.boundingBox())!;
  for (const part of [bar.locator("> span"), bar.getByText("複製失敗")]) {
    const box = (await part.boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(row.x);
    expect(box.y).toBeGreaterThanOrEqual(row.y);
    expect(box.y + box.height).toBeLessThanOrEqual(row.y + row.height);
  }
});

test("a code block says so when copying fails", async ({ page }) => {
  await page.goto(FASTAPI_POST);
  await page.evaluate(() => (navigator.clipboard.writeText = () => Promise.reject(new Error("denied"))));
  await page.locator(".copy-code").first().click();
  await expect(page.locator(".copy-code").first().getByText("複製失敗")).toBeInViewport({ ratio: 1 });
});

for (const [width, scale, expected] of [[390, 2, 800], [1280, 1, 800], [1280, 2, 1200]] as const) {
  test(`an article image loads its ${expected}px AVIF copy at ${width}px and ${scale}x, and zooms to the original`, async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: scale });
    const page = await context.newPage();
    await page.goto(FASTAPI_POST);
    const image = page.locator(".article-body picture img").first();
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.currentSrc)).toMatch(new RegExp(`/resized/[a-f0-9]{64}-${expected}\\.avif$`));
    const column = (await page.locator(".article-body").boundingBox())!.width;
    expect((await image.boundingBox())!.width).toBeCloseTo(column, 0);
    await image.click();
    await expect(page.locator("dialog.image-zoom img")).toHaveAttribute("src", /\/images\/[a-f0-9]{64}\.webp$/);
    await context.close();
  });
}

test("body images open in a dialog that closes on click or Escape", async ({ page }) => {
  await page.goto(FASTAPI_POST);
  const image = page.locator(".article-body figure img").first();
  const dialog = page.locator("dialog.image-zoom");
  await image.click();
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await image.click();
  await page.mouse.click(5, 5);
  await expect(dialog).toBeHidden();
});

test("the back-to-top button appears after scrolling and returns to the top", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 600 });
  await page.goto(FASTAPI_POST);
  // Hidden from assistive tech until shown, so getByRole would not find it.
  const top = page.locator(".back-to-top");
  await expect(top).toHaveAttribute("aria-hidden", "true");
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await expect(top).toHaveAttribute("aria-hidden", "false");
  await top.click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});

test("a section opened from the table of contents is highlighted, then fades without moving", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 500 });
  await page.goto(FASTAPI_POST);
  const heading = page.locator(".article-body h2").nth(1);
  const background = () => heading.evaluate((e) => getComputedStyle(e).backgroundColor);
  const plain = await background();
  const height = (await heading.boundingBox())!.height;
  await page.getByRole("navigation", { name: "目錄" }).getByRole("link", { name: await heading.innerText() }).click();
  await expect.poll(background).not.toBe(plain);
  expect((await heading.boundingBox())!.height).toBe(height);
  await expect.poll(background).toBe(plain);
});

test("a heading's # link appears on hover, goes to the section and copies its URL", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.setViewportSize({ width: 1280, height: 500 });
  await page.goto(`${FASTAPI_POST}?from=feed`);
  const heading = page.locator(".article-body h2").nth(1);
  const link = heading.getByRole("link", { name: "這一節的連結" });
  await expect(link).toHaveCSS("opacity", "0");
  await heading.hover();
  await expect(link).toHaveCSS("opacity", "1");
  await link.click();
  await expect(link).toHaveText("已複製");
  const id = encodeURIComponent((await heading.getAttribute("id"))!);
  expect(new URL(page.url()).hash).toBe(`#${id}`);
  // The query string is the reader's own and stays out of the shared URL.
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(new URL(`#${id}`, page.url().split("?")[0]).href);
  await expect(link).toHaveText("");
});

test("a heading's # link always shows on a touch screen and is at least 24px", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto(FASTAPI_POST);
  const links = await page.locator(".article-body .heading-link").all();
  expect(links.length).toBeGreaterThan(0);
  for (const link of links) {
    await expect(link).toHaveCSS("opacity", "1");
    const box = (await link.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(24);
  }
  await context.close();
});

test("on a touch screen, share buttons, contents links, page links and tag chips are at least 44px", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  const expectLargeTargets = async (selector: string) => {
    const targets = await page.locator(selector).all();
    expect(targets.length, selector).toBeGreaterThan(0);
    for (const target of targets) {
      const box = (await target.boundingBox())!;
      expect(Math.min(box.width, box.height), selector).toBeGreaterThanOrEqual(44);
    }
  };
  await page.goto(FASTAPI_POST);
  await expect(page.locator(".share button")).toBeVisible();
  await expectLargeTargets(".share a, .share button");
  await expectLargeTargets(".topic-chip, .article-tags a");
  await page.getByRole("button", { name: "目錄" }).tap();
  await expectLargeTargets(".toc a, .toc-close");
  await page.goto("about/");
  await expectLargeTargets(".links a, .project-links a");
  await page.goto("tags/");
  await expectLargeTargets(".taxon-cards a, .taxon-tabs a");
  // The sample site has too few posts for a second page.
  await page.locator("main").evaluate((main) => {
    main.insertAdjacentHTML("beforeend", '<nav class="pagination"><a href="#1" class="button">← 上一頁</a><ol><li><a href="#1">1</a></li></ol><a href="#3" class="button">下一頁 →</a></nav>');
  });
  await expectLargeTargets(".pagination a");
  await context.close();
});

/** Moves down and back up to the same position, as a phone's nav comes back only on the way up. */
async function showNav(page: Page) {
  // An earlier scroll's event may still be due; taken for the first one here, both moves would count as none.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  const y = await page.evaluate(() => scrollY);
  for (const top of [y + 20, y]) {
    await page.evaluate((to) => new Promise((done) => {
      addEventListener("scroll", () => requestAnimationFrame(done), { once: true });
      scrollTo(0, to);
    }), top);
  }
  // Playwright would scroll the page up to click a link in a nav that is still off the screen.
  await expect.poll(async () => (await page.getByRole("banner").getByRole("navigation").boundingBox())!.y).toBe(0);
  expect(await page.evaluate(() => scrollY)).toBe(y);
}

test("a phone's nav makes room while the reader moves down, and returns on the way up or for the keyboard", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto(FASTAPI_POST);
  const nav = page.getByRole("banner").getByRole("navigation");
  const top = async () => Math.round((await nav.boundingBox())!.y);
  const height = (await nav.boundingBox())!.height;
  await page.mouse.move(200, 400);
  await page.mouse.wheel(0, 400);
  await expect.poll(top).toBe(-Math.round(height));
  await page.mouse.wheel(0, -60);
  await expect.poll(top).toBe(0);
  for (const focus of [() => page.keyboard.press("Control+k"), () => nav.getByRole("link", { name: "關於" }).focus()]) {
    await page.mouse.wheel(0, 100);
    await expect.poll(top).toBe(-Math.round(height));
    const y = await page.evaluate(() => scrollY);
    await focus();
    await expect.poll(top).toBe(0);
    expect(await page.evaluate(() => scrollY)).toBe(y);
    // Closes the search box, and moves the focus out of the nav.
    await page.mouse.click(5, 400);
  }
});

test("on a desktop screen the nav stays while the reader moves down", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 700 });
  await page.goto(FASTAPI_POST);
  await page.mouse.move(600, 400);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(400);
  await expect.poll(async () => (await page.getByRole("banner").getByRole("navigation").boundingBox())!.y).toBe(0);
});

test("an article of the last week shows how many days ago it came out, and its date on hover", async ({ page }) => {
  await page.goto("posts/");
  const time = page.locator(".article-card time").first();
  const date = (await time.textContent())!;
  const published = new Date((await time.getAttribute("datetime"))!);
  await expect(time).not.toHaveAttribute("title");
  await page.clock.setFixedTime(new Date(published.getTime() + 3 * 86_400_000));
  await page.reload();
  await expect(time).toHaveText("3 天前");
  await expect(time).toHaveAttribute("title", date);
});

for (const width of [390, 1280]) {
  test(`the header nav stays on screen while reading and never covers an anchor target: ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 500 });
    await page.goto(FASTAPI_POST);
    const nav = page.getByRole("banner").getByRole("navigation");
    const heading = page.locator(".article-body h2").nth(1);
    await page.goto(`${FASTAPI_POST}#${encodeURIComponent((await heading.getAttribute("id"))!)}`);
    // Following the anchor moves down, which hides a phone's nav; moving up shows it.
    if (width === 390) await showNav(page);
    await expect.poll(async () => (await nav.boundingBox())!.y).toBe(0);
    const navBottom = (await nav.boundingBox())!.height;
    const gap = (await heading.boundingBox())!.y - navBottom;
    expect(gap).toBeGreaterThanOrEqual(8);
    expect(gap).toBeLessThanOrEqual(24);

    const scrolled = await page.evaluate(() => scrollY);
    const box = page.getByRole("searchbox", { name: "搜尋文章" });
    await box.click();
    await box.pressSequentially("FastAPI");
    await page.keyboard.press("Shift+Tab");
    expect(await page.evaluate(() => scrollY)).toBe(scrolled);
    await box.focus();
    await expect(page.locator(".search-preview").getByRole("link", { name: /用 FastAPI 打造/ })).toBeInViewport();
    // On a phone the open box covers the links until a tap elsewhere closes it.
    await page.mouse.click(5, 400);
    await nav.getByRole("link", { name: "首頁" }).click();
    await expect(page).toHaveURL(/\/personal-blog\/$/);
  });
}

for (const width of [390, 1280]) {
  test(`a page opened from the sticky nav starts at its top, and going back restores the position: ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 700 });
    // Next.js alone leaves the title under the nav: after a short scroll, or when a short page clamps a deep one.
    for (const y of [130, 400]) {
      await page.goto(FASTAPI_POST);
      await page.evaluate((top) => scrollTo(0, top), y);
      await showNav(page);
      await page.getByRole("banner").getByRole("link", { name: "關於" }).click();
      await expect(page.locator("h1")).toHaveText(profile.name);
      expect(await page.evaluate(() => scrollY)).toBe(0);
      await page.goBack();
      await expect.poll(() => page.evaluate(() => scrollY)).toBe(y);
    }
  });
}

test("the archive switches between newest and oldest first", async ({ page }) => {
  await page.goto("archive/");
  const first = page.locator(".archive-list a").first();
  await expect(first).toHaveText("Next.js Static Export 部署到 GitHub Pages");
  await page.getByRole("button", { name: "由新到舊" }).click();
  await expect(first).toHaveText("沒有標籤的短文");
});

test("the archive leads to a year's review with its topics, series and articles", async ({ page }) => {
  await page.goto("archive/");
  await page.getByRole("link", { name: "2026 年回顧" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("2026 年回顧");
  await expect(page.locator("h1 + p")).toHaveText(/^這一年發布了 3 篇文章，共約 \d+ 字。$/);
  await expect(page.locator(".taxon-index a")).toHaveText(["Backend2", "Frontend1", "自建 CMS2"]);
  await expect(page.locator(".archive-list a")).toHaveCount(3);
  await expect(page.getByRole("region", { name: "分享這份回顧" }).getByRole("link", { name: "分享到 LINE" })).toBeVisible();
  // The sample has one year, so there is no other year to go to.
  await expect(page.getByRole("navigation", { name: "其他年份" }).getByRole("link")).toHaveText(["所有年份"]);
});

test("the first Tab reaches a skip link that jumps to the main content", async ({ page }) => {
  await page.goto("");
  await page.keyboard.press("Tab");
  const skip = page.getByRole("link", { name: "跳到主要內容" });
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await skip.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});

for (const width of [390, 1280]) {
  test(`every Tab stop shows the same focus ring, never cut off, at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const faults: string[] = [];
    for (const path of ["", "posts/", "archive/", "archive/2026/", "topics/backend/", "about/", "search/?q=static", FASTAPI_POST, SYNTAX_POST, "series/", "series/build-a-cms/", "404.html"]) {
      await page.goto(path);
      if (path.startsWith("search")) await expect(page.locator("main .article-list a").first()).toBeVisible();
      let stops = 0;
      for (; stops < 200; stops++) {
        await page.keyboard.press("Tab");
        const fault = await page.evaluate(() => {
          const el = document.activeElement as HTMLElement;
          if (el === document.body) return "end";
          if (el.tagName === "IFRAME" || el.dataset.tabbed) return el.dataset.tabbed ? "end" : "";
          el.dataset.tabbed = "1";
          const style = getComputedStyle(el);
          const probe = document.createElement("i");
          probe.style.color = "var(--accent)";
          document.body.append(probe);
          const ring = `${getComputedStyle(probe).color} solid 2px`;
          probe.remove();
          const name = `${el.tagName}.${el.className} "${el.textContent?.trim().slice(0, 20)}"`;
          if (`${style.outlineColor} ${style.outlineStyle} ${style.outlineWidth}` !== ring) return `${name}: ${style.outline}`;
          const reach = 2 + parseFloat(style.outlineOffset);
          const box = el.getBoundingClientRect();
          if (box.left < reach || box.right + reach > innerWidth) return `${name}: past the screen edge`;
          for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
            if (getComputedStyle(up).overflow === "visible") continue;
            const clip = up.getBoundingClientRect();
            if (box.left - reach < clip.left || box.right + reach > clip.right || box.top - reach < clip.top || box.bottom + reach > clip.bottom)
              return `${name}: cut off by ${up.tagName}.${up.className}`;
          }
          return "";
        });
        if (fault === "end") break;
        if (fault) faults.push(`/${path} ${fault}`);
      }
      expect(stops, path).toBeGreaterThan(5);
    }
    expect(faults).toEqual([]);
  });
}

test("the 404 page lists the latest posts", async ({ page }) => {
  await page.goto("404.html");
  await expect(page.getByRole("heading", { name: "最新文章" })).toBeVisible();
  await expect(page.locator("main li")).toHaveCount(3);
});

test("the 404 page searches the site", async ({ page }) => {
  await page.goto("404.html");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("這一頁不見了");
  const form = page.getByRole("search", { name: "搜尋全站" });
  await form.getByRole("searchbox").fill("static");
  await form.getByRole("button", { name: "搜尋" }).click();
  await expect(page).toHaveURL(/\/search\/\?q=static$/);
  await expect(page.locator("main .article-list a").first()).toBeVisible();
});

test("an article card lifts onto a surface on hover and opens its post from its bottom edge", async ({ page }) => {
  await page.goto("posts/");
  const card = page.locator(".article-card").first();
  const surface = () => card.evaluate((el) => getComputedStyle(el, "::before").opacity);
  const box = (await card.boundingBox())!;
  expect(await surface()).toBe("0");
  await page.mouse.move(box.x + 20, box.y + box.height - 1);
  await expect.poll(surface).toBe("1");
  await expect.poll(async () => box.y - (await card.boundingBox())!.y).toBeCloseTo(2);
  // Below the last card nothing covers the 2px that a lifted card leaves, so a hover there would flicker.
  const last = page.locator(".article-card").last();
  const scrollTo = (top: number) => page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), top);
  await scrollTo(10_000);
  const lastBox = (await last.boundingBox())!;
  await last.evaluate((el) => {
    el.dataset.enters = "0";
    el.addEventListener("mouseenter", () => (el.dataset.enters = String(Number(el.dataset.enters) + 1)));
  });
  for (const y of [-1, 1]) {
    for (let x = 0; x < 30; x++) {
      await page.mouse.move(lastBox.x + 20 + x, lastBox.y + lastBox.height + y);
      await page.waitForTimeout(16);
    }
  }
  expect(Number(await last.getAttribute("data-enters"))).toBe(1);

  await scrollTo(0);
  await page.mouse.move(box.x + 20, box.y + box.height - 1);
  const title = await card.locator(".post-link").textContent();
  await page.mouse.click(box.x + 20, box.y + box.height - 1);
  await expect(page.locator("h1")).toHaveText(title!);

  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("posts/");
  await card.hover();
  await expect.poll(surface).toBe("1");
  expect((await card.boundingBox())!.y).toBe(box.y);
});

test("pinned articles lead the home page as large cards, with the cover across the card", async ({ page }) => {
  await page.goto("");
  const cards = page.locator(".article-card");
  await expect(cards.locator(".pin-badge")).toHaveText(["置頂", "置頂"]);
  const pinned = cards.first();
  await expect(pinned.locator(".post-link")).toHaveText("用 FastAPI 打造個人部落格的後端");
  const banner = pinned.locator("img");
  await expect.poll(() => banner.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(1200);
  const [card, image, title] = [await pinned.boundingBox(), await banner.boundingBox(), await pinned.locator(".post-link").boundingBox()];
  expect(card!.width - image!.width).toBeCloseTo(2);
  expect(title!.y).toBeGreaterThan(image!.y + image!.height);
  // The title link lies over the image.
  await page.mouse.click(image!.x + image!.width / 2, image!.y + image!.height / 2);
  await expect(page).toHaveURL(new RegExp(FASTAPI_POST));

  await page.goto("posts/");
  await expect(page.locator(".pinned-card")).toHaveCount(0);

  // A word longer than the card, in the title or the excerpt, must not widen the page.
  await page.setViewportSize({ width: 320, height: 700 });
  for (const part of [".post-link", ".excerpt"]) {
    await page.goto("");
    await pinned.locator(part).evaluate((el) => (el.textContent = "AbstractSingletonProxyFactoryBean".repeat(2)));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  }
});

test("a reader goes from an article to its series page and on to every series", async ({ page }) => {
  await page.goto(FASTAPI_POST);
  const series = page.getByRole("navigation", { name: "系列：自建 CMS" });
  await series.getByText("系列：自建 CMS").click();
  await series.getByRole("link", { name: "系列介紹頁" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("自建 CMS");
  await expect(page.locator(".post-link")).toHaveText(["沒有標籤的短文", "用 FastAPI 打造個人部落格的後端"]);
  await page.goto("topics/");
  await page.getByRole("navigation", { name: "分類" }).getByRole("link", { name: "系列" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("系列");
  await expect(page.locator(".taxon-cards a")).toHaveText(["自建 CMS2 篇最新：用 FastAPI 打造個人部落格的後端"]);
});

test("the header marks the section the reader is in, also after client navigation", async ({ page }) => {
  const current = page.getByRole("banner").locator("a[aria-current]");
  for (const [path, label, value] of [
    ["", "首頁", "page"],
    ["posts/", "文章", "page"],
    [FASTAPI_POST, "文章", "true"],
    ["archive/", "文章", "true"],
    ["topics/", "分類", "page"],
    ["tags/", "分類", "true"],
    ["series/build-a-cms/", "分類", "true"],
    ["about/", "關於", "page"],
  ] as const) {
    await page.goto(path);
    await expect(current).toHaveText([label]);
    await expect(current).toHaveAttribute("aria-current", value);
  }
  await page.getByRole("banner").getByRole("link", { name: "分類" }).click();
  await expect(current).toHaveText(["分類"]);
  await page.goto("search/");
  await expect(current).toHaveCount(0);
});

test("on a phone the header is one row, and its search icon opens a box over that row", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("");
  const nav = page.getByRole("banner").getByRole("navigation");
  const links = nav.getByRole("link");
  const box = nav.getByRole("searchbox", { name: "搜尋文章" });
  const toggle = nav.getByRole("button");
  await expect(links).toHaveText(["首頁", "文章", "分類", "關於"]);
  const middles = [];
  for (const item of [...(await links.all()), box, toggle]) {
    const { y, height } = (await item.boundingBox())!;
    middles.push(y + height / 2);
  }
  expect(Math.max(...middles) - Math.min(...middles)).toBeLessThan(4);
  const height = (await nav.boundingBox())!.height;
  expect(height).toBeLessThan(60);
  expect((await box.boundingBox())!.width).toBe(36);

  await box.click();
  const navWidth = (await nav.boundingBox())!.width;
  await expect.poll(async () => (await box.boundingBox())!.width).toBe(navWidth);
  expect((await nav.boundingBox())!.height).toBe(height);
  await box.pressSequentially("FastAPI");
  // Safari blurs the box on a tap without focusing the link; the result must not move away.
  await box.evaluate((el: HTMLInputElement) => el.blur());
  expect((await box.boundingBox())!.width).toBe(navWidth);
  await page.locator("main").click({ position: { x: 5, y: 300 } });
  await expect.poll(async () => (await box.boundingBox())!.width).toBe(36);

  await page.goto("search/?q=FastAPI");
  await expect(box).toHaveValue("FastAPI");
  expect((await box.boundingBox())!.width).toBe(navWidth);
});

for (const path of ["", FASTAPI_POST, SYNTAX_POST, "archive/", "archive/2026/", "search/"]) {
  test(`no horizontal scrolling at phone width: /${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  });
}

test("the table of contents sits beside the article on wide screens and highlights the current section", async ({ page }) => {
  await page.setViewportSize({ width: 1400, height: 800 });
  await page.goto(FASTAPI_POST);
  const toc = page.getByRole("navigation", { name: "目錄" });
  await expect(toc).toBeVisible();
  await expect(page.getByRole("button", { name: "目錄", exact: true })).toBeHidden();
  const links = toc.getByRole("link");
  await expect(links.first()).toHaveAttribute("aria-current", "location");
  await links.nth(2).click();
  await expect(links.nth(2)).toHaveAttribute("aria-current", "location");
  await expect(links.first()).not.toHaveAttribute("aria-current", "location");
  await expect(toc).toBeVisible();
});

test("the table of contents slides up from the bottom on narrow screens", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(FASTAPI_POST);
  const toc = page.getByRole("navigation", { name: "目錄" });
  const toggle = page.getByRole("button", { name: "目錄", exact: true });
  await expect(toc).toBeHidden();
  await toggle.click();
  await expect(toc).toBeVisible();
  await expect.poll(async () => { const box = (await toc.boundingBox())!; return [box.x, box.width, Math.round(box.y + box.height)]; }).toEqual([0, 390, 800]);
  await page.keyboard.press("Escape");
  await expect(toc).toBeHidden();
  await expect(toggle).toBeFocused();
  await toggle.click();
  const target = toc.getByRole("link").nth(2);
  const id = (await target.getAttribute("href"))!.slice(1);
  await target.click();
  await expect(toc).toBeHidden();
  await expect(page).toHaveURL(new RegExp(`#${encodeURIComponent(id)}$`));
  await toggle.click();
  await expect(target).toHaveAttribute("aria-current", "location");
});

test("an article page carries a BlogPosting JSON-LD whose headline is the h1, and a BreadcrumbList ending at it", async ({ page }) => {
  await page.goto(FASTAPI_POST);
  const scripts = page.locator('script[type="application/ld+json"]');
  await expect(scripts).toHaveCount(2);
  const [post, crumbs] = (await scripts.allTextContents()).map((t) => JSON.parse(t));
  const h1 = await page.locator("h1").innerText();
  expect(post["@type"]).toBe("BlogPosting");
  expect(post.headline).toBe(h1);
  expect(crumbs["@type"]).toBe("BreadcrumbList");
  expect(crumbs.itemListElement.at(-1).name).toBe(h1);
});

test("the home page carries a WebSite JSON-LD, the listed articles, and no Search Console tag by default", async ({ page }) => {
  await page.goto("");
  const scripts = page.locator('script[type="application/ld+json"]');
  await expect(scripts).toHaveCount(2);
  const [site, collection] = (await scripts.allTextContents()).map((t) => JSON.parse(t));
  expect(site["@type"]).toBe("WebSite");
  expect(collection["@type"]).toBe("CollectionPage");
  const titles = await page.locator(".article-list .post-link").allInnerTexts();
  expect(collection.mainEntity.itemListElement.map((i: { name: string }) => i.name)).toEqual(titles);
  await expect(page.locator('meta[name="google-site-verification"]')).toHaveCount(0);
});

test("a post offers share links to its slug URL and copies it", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("posts/nextjs-static-export/");
  const share = page.getByRole("region", { name: "分享這篇文章" });
  const url = "https://example.com/personal-blog/posts/nextjs-static-export/";
  const facebook = await share.getByRole("link", { name: "分享到 Facebook" }).getAttribute("href");
  expect(new URL(facebook!).searchParams.get("u")).toBe(url);
  await expect(share.getByRole("link", { name: "分享到 LINE" })).toHaveAttribute("target", "_blank");
  await share.getByRole("button", { name: "複製連結" }).click();
  await expect(share.getByRole("button", { name: "已複製" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
});

test("copying again shows the result for the full time again", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.clock.install();
  await page.goto(FASTAPI_POST);
  const code = page.locator(".copy-code").first();
  const link = page.getByRole("region", { name: "分享這篇文章" }).locator("button");
  for (const [button, idle] of [[code, "複製程式碼"], [link, "複製連結"]] as const) {
    await expect(button).toHaveAccessibleName(idle);
    await button.click();
    await expect(button).toHaveAccessibleName("已複製");
    await page.clock.runFor(1500);
    await button.click();
    await page.clock.runFor(1000);
    await expect(button).toHaveAccessibleName("已複製");
    await page.clock.runFor(1500);
    await expect(button).toHaveAccessibleName(idle);
  }
});

test("the meta CSP is enforced without violations and blocks unlisted inline scripts", async ({ page }) => {
  type Probe = { __violations: string[]; __ran?: number };
  await page.addInitScript(() => {
    const w = window as unknown as Probe;
    w.__violations = [];
    document.addEventListener("securitypolicyviolation", (e) => w.__violations.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile}:${e.lineNumber} ${e.sample}`));
  });
  for (const path of ["", FASTAPI_POST, SYNTAX_POST]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);
    expect(await page.evaluate(() => (window as unknown as Probe).__violations)).toEqual([]);
    const ran = await page.evaluate(() => {
      const script = document.createElement("script");
      script.textContent = "window.__ran = 1";
      document.body.append(script);
      return (window as unknown as Probe).__ran;
    });
    expect(ran).toBeUndefined();
  }
});

test.describe("on a touch screen", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test("the Facebook button opens the system share sheet instead of the app", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { shared?: ShareData };
      navigator.share = async (data) => void (w.shared = data);
    });
    await page.goto("posts/nextjs-static-export/");
    await page.getByRole("link", { name: "分享到 Facebook" }).click();
    const shared = await page.evaluate(() => (window as unknown as { shared?: ShareData }).shared);
    expect(shared?.url).toBe("https://example.com/personal-blog/posts/nextjs-static-export/");
    expect(page.context().pages()).toHaveLength(1);
  });

  test("the last button opens the share sheet instead of copying", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { shared?: ShareData };
      navigator.share = async (data) => void (w.shared = data);
    });
    await page.goto("posts/nextjs-static-export/");
    const share = page.getByRole("region", { name: "分享這篇文章" });
    await expect(share.getByRole("button", { name: "複製連結" })).toHaveCount(0);
    await share.getByRole("button", { name: "更多分享方式" }).click();
    const shared = await page.evaluate(() => (window as unknown as { shared?: ShareData }).shared);
    expect(shared).toEqual({ url: "https://example.com/personal-blog/posts/nextjs-static-export/", title: "Next.js Static Export 部署到 GitHub Pages" });
  });
});

test("a wrapped article title splits into lines of similar width on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(SYNTAX_POST);
  const widths = await page.getByRole("heading", { level: 1 }).evaluate((h1) => {
    const range = document.createRange();
    range.selectNodeContents(h1);
    const lines = new Map<number, number>();
    for (const r of range.getClientRects()) lines.set(Math.round(r.top), (lines.get(Math.round(r.top)) ?? 0) + r.width);
    return [...lines.values()];
  });
  expect(widths.length).toBeGreaterThan(1);
  expect(Math.min(...widths) / Math.max(...widths)).toBeGreaterThan(0.6);
});

test("the dark theme softens an article's images until the reader looks at one", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("theme", "dark"));
  await page.goto(FASTAPI_POST);
  const image = page.locator(".article-body img").first();
  await expect(image).toHaveCSS("filter", "brightness(0.9)");
  await image.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("dialog.image-zoom img")).toHaveCSS("filter", "none");
  await page.keyboard.press("Escape");
  await expect(image).toHaveCSS("filter", "none"); // focused again
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await image.hover();
  await expect(image).toHaveCSS("filter", "none");
  await page.evaluate(() => (document.documentElement.dataset.theme = "light"));
  await page.mouse.move(0, 0);
  await expect(image).toHaveCSS("filter", "none");
});

test("the comments script loads only when the reader gets near the comments", async ({ page }) => {
  const requests: string[] = [];
  await page.route("https://giscus.app/**", (route) => {
    requests.push(route.request().url());
    return route.abort();
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(SYNTAX_POST, { waitUntil: "networkidle" });
  const comments = page.locator(".comments");
  expect(await comments.evaluate((section) => section.getBoundingClientRect().top)).toBeGreaterThan(844 + 800);
  expect(requests).toEqual([]);
  await page.locator(".post-nav").scrollIntoViewIfNeeded();
  await expect.poll(() => requests).toEqual(["https://giscus.app/client.js"]);
  // An observer reports once a frame, so leave and come back a few frames apart.
  await comments.evaluate(async (section) => {
    const frames = async () => {
      for (let i = 0; i < 5; i++) await new Promise(requestAnimationFrame);
    };
    section.querySelector("script")!.dataset.first = "";
    scrollTo(0, 0);
    await frames();
    scrollTo(0, document.documentElement.scrollHeight);
    await frames();
  });
  await expect(comments.locator("script[data-first]")).toHaveCount(1);
});

test("comments use the theme picked before their script loads", async ({ page }) => {
  await page.route("https://giscus.app/**", (route) => route.abort());
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => localStorage.setItem("theme", "light"));
  await page.goto(SYNTAX_POST);
  await pickTheme(page, "深色");
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.locator(".post-nav").scrollIntoViewIfNeeded();
  await expect(page.locator(".comments script")).toHaveAttribute("data-theme", "dark");
});

test("the comments script loads at once when signing in to giscus returns to the article", async ({ page }) => {
  const script = page.waitForRequest("https://giscus.app/client.js");
  await page.route("https://giscus.app/**", (route) => route.abort());
  await page.goto(`${SYNTAX_POST}?giscus=session`);
  await script;
  expect(await page.evaluate(() => scrollY)).toBe(0);
});

test("the blocks after an article's text are each set off by a line and the same space", async ({ page }) => {
  await page.route("https://giscus.app/**", (route) => route.abort());
  await page.goto(FASTAPI_POST);
  const comments = page.locator(".comments");
  await expect(comments).toHaveCSS("border-top-width", "0px");
  const invitation = comments.getByText("歡迎用 GitHub 帳號留言");
  await expect(invitation).toBeHidden(); // nothing to comment in yet
  // Stands in for the giscus frame.
  await comments.evaluate((section) => section.append(document.createElement("iframe")));
  await expect(invitation).toBeVisible();
  const styles = await page.locator(".related, .post-nav, .share, .comments").evaluateAll((blocks) =>
    blocks.map((b) => {
      const { marginTop, paddingTop, borderTop } = getComputedStyle(b);
      return `${marginTop} ${paddingTop} ${borderTop}`;
    }),
  );
  expect(styles).toHaveLength(4);
  expect(new Set(styles).size).toBe(1);
  expect(styles[0]).toMatch(/^32px 32px 1px solid /);
});

test("a phone's notch and home indicator cover neither the text nor the buttons fixed to the screen's edges", async ({ page, context }) => {
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto(FASTAPI_POST);
  // The insets of a phone held sideways.
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 0, right: 59, bottom: 21, left: 59 } });
  await page.mouse.wheel(0, 900);
  const toggle = page.getByRole("button", { name: "目錄", exact: true });
  const box = async (locator: typeof toggle) => (await locator.boundingBox())!;
  for (const button of [toggle, page.locator(".back-to-top")]) {
    await expect(button).toBeInViewport();
    const { x, y, width, height } = await box(button);
    expect(x).toBeGreaterThanOrEqual(59);
    expect(x + width).toBeLessThanOrEqual(844 - 59);
    expect(y + height).toBeLessThanOrEqual(390 - 21);
  }
  expect((await box(page.locator(".article-body p").first())).x).toBeGreaterThanOrEqual(59);
  await toggle.click();
  const link = page.getByRole("navigation", { name: "目錄" }).getByRole("link").first();
  await expect.poll(async () => (await box(link)).x).toBeGreaterThanOrEqual(59);
});

test("a table too wide for a phone scrolls in its own box, by keyboard too, and a tall one keeps its header row", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(SYNTAX_POST);
  const box = page.getByRole("group", { name: "表格" });
  await box.scrollIntoViewIfNeeded();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  expect(await box.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeGreaterThan(0);
  await box.focus();
  await page.keyboard.press("ArrowRight");
  await expect.poll(() => box.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);

  await box.evaluate((el) => {
    const body = el.querySelector("tbody")!;
    for (let i = 0; i < 40; i++) body.append(body.rows[0]!.cloneNode(true));
    el.scrollTop = 500;
  });
  const top = (await box.boundingBox())!.y;
  const header = (await box.getByRole("columnheader").first().boundingBox())!;
  expect(Math.abs(header.y - top)).toBeLessThanOrEqual(1);

  // On paper the whole table shows, and the header stays above the first row instead of following the window.
  await page.emulateMedia({ media: "print" });
  await box.getByRole("cell").last().scrollIntoViewIfNeeded();
  expect((await box.boundingBox())!.y).toBeLessThan(0);
  const printed = (await box.getByRole("columnheader").first().boundingBox())!;
  const firstRow = (await box.getByRole("cell").first().boundingBox())!;
  expect(printed.y + printed.height).toBeLessThanOrEqual(firstRow.y + 1);
  expect(await box.evaluate((el) => el.scrollHeight - el.clientHeight)).toBe(0);
});

test("the home page's HTML does not ask for code that only articles need", async ({ request }) => {
  // From the HTML, because once a page has loaded, Next.js adds the scripts of the articles it links to.
  const scripts = async (path: string) => {
    const html = await (await request.get(path)).text();
    const urls = [...html.matchAll(/<script[^>]* src="([^"]+)"/g)].map((m) => m[1]!);
    return (await Promise.all(urls.map(async (url) => (await request.get(url)).text()))).join("\n");
  };
  // Text from the comments, the copy buttons, the share buttons and the table of contents. Update it when those change.
  const articleOnly = ["https://giscus.app/client.js", "copy-code", "分享這篇文章", "目錄"];
  const [article, home] = [await scripts(FASTAPI_POST), await scripts("")];
  expect(articleOnly.filter((text) => !article.includes(text)), "not found on an article").toEqual([]);
  expect(articleOnly.filter((text) => home.includes(text)), "found on the home page").toEqual([]);
});

test("Windows high contrast keeps the current page's mark, the timeline dots and the reading progress", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  const background = (selector: string, pseudo?: string) => page.locator(selector).first().evaluate((e, pseudo) => getComputedStyle(e, pseudo).backgroundColor, pseudo);
  await page.goto("about/");
  await expect(page.locator("header nav a[aria-current]")).toHaveCSS("text-decoration-line", "underline");
  expect(await background(".experience-list li", "::before")).not.toBe(await background("body"));
  await page.goto(FASTAPI_POST);
  expect(await background(".reading-progress")).not.toBe(await background("body"));
});

test("a reader who asks for more contrast gets darker muted text and borders in each theme", async ({ page }) => {
  const color = (name: string) => page.evaluate((name) => getComputedStyle(document.body.appendChild(Object.assign(document.createElement("i"), { style: `color: var(--${name})` }))).color, name);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, contrast: "no-preference" });
    await page.goto("");
    const normal = [await color("muted"), await color("border")];
    await page.emulateMedia({ colorScheme, contrast: "more" });
    const more = [await color("muted"), await color("border")];
    expect(more[0]).not.toBe(normal[0]);
    expect(more[1]).not.toBe(normal[1]);
  }
});

test("the search box's hint uses the muted text colour, which is readable in each theme", async ({ page }) => {
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await page.goto("");
    const [hint, muted] = await page.evaluate(() => [
      getComputedStyle(document.querySelector("header input")!, "::placeholder").color,
      getComputedStyle(document.querySelector(".meta")!).color,
    ]);
    expect(hint).toBe(muted);
  }
});

test("the footer lists the site's pages and the author's links, and leads back to the top", async ({ page }) => {
  await page.goto("about/");
  const footer = page.getByRole("contentinfo");
  await expect(footer.getByRole("navigation", { name: "頁尾" }).getByRole("link")).toHaveText(["文章", "分類", "歸檔", "關於", "RSS"]);
  await expect(footer.getByRole("link", { name: profile.links[0].label })).toHaveAttribute("href", profile.links[0].url);
  await expect(footer).toContainText(/網站更新於 \d{4}年/);
  await page.setViewportSize({ width: 390, height: 500 });
  await footer.getByRole("link", { name: "回到頂端" }).click();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
});

test("the home page shows two columns of cards on wide screens and a list on phones", async ({ page }) => {
  await page.goto("");
  const grid = page.locator(".article-grid");
  const width = async (selector: string) => Math.round((await grid.locator(selector).last().boundingBox())!.width);
  const full = Math.round((await grid.boundingBox())!.width);
  expect((await grid.evaluate((el) => getComputedStyle(el).gridTemplateColumns)).split(" ")).toHaveLength(2);
  // Pinned articles, and the last of an odd number, have a row to themselves.
  expect(await width(".pinned-card")).toBe(full);
  expect(await width(".article-card:not(.pinned-card)")).toBe(full);
  await page.setViewportSize({ width: 390, height: 800 });
  await expect(grid).toHaveCSS("display", "block");
});

test("an article without an image shows its title's first letter instead", async ({ page }) => {
  await page.goto("posts/");
  const letter = page.locator(".article-card", { hasText: "Next.js Static Export" }).locator(".thumbnail-letter");
  await expect(letter).toHaveText("N");
  await expect(letter).toHaveAttribute("aria-hidden", "true");
});

test("the article list leads to each topic", async ({ page }) => {
  await page.goto("posts/");
  await page.getByRole("navigation", { name: "依主題瀏覽" }).getByRole("link", { name: "Backend" }).click();
  await expect(page).toHaveURL(/\/topics\/backend\/$/);
});

test("cards move into place while scrolling, and not for readers who prefer reduced motion", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto("posts/");
  const last = page.locator(".article-card").last();
  const offset = () => last.evaluate((el) => getComputedStyle(el).translate);
  expect(await offset()).toBe("0px 24px");
  await page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
  await expect.poll(offset).toMatch(/^(none|0px)$/);
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  await page.emulateMedia({ reducedMotion: "reduce" });
  expect(await offset()).toBe("none");
});
