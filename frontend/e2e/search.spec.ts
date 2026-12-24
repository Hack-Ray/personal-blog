import { expect, test, type Page, type Route } from "@playwright/test";
import { pickTheme } from "./theme.ts";
import { article, content } from "../test-fixtures/search.ts";
import type { Slug } from "../src/content/model.ts";
import { buildSearchAssets, type SearchAssets } from "../src/content/search-assets.ts";

function gate() {
  let release!: () => void;
  const promise = new Promise<void>((resolve) => { release = resolve; });
  return { promise, release };
}

async function mockSearch(page: Page, assets: SearchAssets, handle: (route: Route, json: string, year: number) => Promise<void>) {
  const requested: string[] = [];
  page.on("request", (request) => {
    if (/\/search-(?:metadata\.json|index\.json|data\/)/.test(request.url())) requested.push(new URL(request.url()).pathname);
  });
  await page.route("**/search-metadata.json", (route) => route.fulfill({ contentType: "application/json", body: assets.metadataJson }));
  await page.route("**/search-data/*/chunk.json", async (route) => {
    const asset = new URL(route.request().url()).pathname.split("/").at(-2)!;
    const json = assets.chunks.get(asset)!;
    await handle(route, json, JSON.parse(json).year);
  });
  return requested;
}

for (const path of ["", "404.html"]) {
  test(`search does not download on ${path || "home"} before interaction`, async ({ page }) => {
    const requests: string[] = [];
    page.on("request", (request) => {
      if (/\/search-(?:metadata\.json|index\.json|data\/)/.test(request.url())) requests.push(request.url());
    });
    await page.goto(path);
    if (path) await expect(page.locator("main li")).toHaveCount(3);
    await pickTheme(page, "淺色");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    expect(requests).toEqual([]);
    await page.getByRole("searchbox").first().focus();
    await expect.poll(() => requests.some((url) => url.endsWith("/search-metadata.json"))).toBe(true);
  });
}

test("the search page adds body matches for an unchanged query as each year arrives", async ({ page }) => {
  const assets = buildSearchAssets(content(
    article("new", 2026, { title: "Recent article", markdown: "x".repeat(180) + " deepneedle" }),
    article("old", 2024, { title: "Older article", markdown: "x".repeat(180) + " deepneedle" }),
  ));
  const newest = gate();
  const oldest = gate();
  const requests = await mockSearch(page, assets, async (route, json, year) => {
    await (year === 2026 ? newest.promise : oldest.promise);
    await route.fulfill({ contentType: "application/json", body: json });
  });
  try {
    await page.goto("search/?q=deepneedle");
    const status = page.locator("main [role=status]");
    await expect(status).toContainText("目前 0 篇符合");
    await expect(status).toHaveAttribute("data-search-phase", "bodies");
    await expect(page.getByRole("region", { name: "建議" })).toHaveCount(0);
    await expect.poll(() => requests.length).toBe(2);
    newest.release();
    await expect(page.locator("main .article-list li")).toHaveCount(1);
    await expect(status).toContainText("目前 1 篇符合");
    await expect(status).toContainText("1/2 年全文");
    await expect.poll(() => requests.length).toBe(3);
    oldest.release();
    await expect(status).toHaveText("2 篇符合");
    await expect(status).toHaveAttribute("data-search-phase", "complete");
    await expect(page.locator("main .article-list li")).toHaveCount(2);
    await expect(page.getByRole("searchbox").first()).toHaveValue("deepneedle");
  } finally {
    newest.release();
    oldest.release();
  }
});

test("while the search data loads, bars stand in for the results and screen readers get the status", async ({ page }) => {
  const pending = gate();
  await page.route("**/search-metadata.json", async (route) => {
    await pending.promise;
    await route.continue();
  });
  try {
    await page.goto("search/");
    await expect(page.locator("main [role=status]")).toHaveText("正在載入搜尋資料…");
    await expect(page.locator("main [role=status]")).not.toHaveClass(/visually-hidden/);
    await page.goto("search/?q=fastapi");
    const skeleton = page.locator("main .skeleton");
    await expect(skeleton).toBeVisible();
    await expect(page.locator("main [role=status]")).toHaveText("正在載入搜尋資料…");
    await page.goto("");
    await page.getByRole("searchbox").first().fill("fastapi");
    await expect(page.locator(".search-preview .skeleton")).toBeVisible();
    pending.release();
    await expect(page.locator(".search-preview li a").first()).toBeVisible();
    await expect(page.locator(".skeleton")).toHaveCount(0);
    await page.goto("search/");
    await expect(page.getByText("在上方搜尋列輸入關鍵字。")).toBeVisible();
    await expect(page.locator(".skeleton")).toHaveCount(0);
  } finally {
    pending.release();
  }
});

test("a finished search without results suggests topics and the latest articles, and typing a match removes them", async ({ page }) => {
  await page.goto("search/?q=nosuchword");
  const suggestions = page.getByRole("region", { name: "建議" });
  await expect(suggestions.getByRole("link", { name: /^Backend/ })).toHaveAttribute("href", /\/topics\/backend\/$/);
  await expect(suggestions.locator('a[href*="/posts/"]')).toHaveCount(3);
  await page.getByRole("searchbox").first().fill("fastapi");
  await expect(page.locator("main .article-list li").first()).toBeVisible();
  await expect(suggestions).toHaveCount(0);
  await page.getByRole("searchbox").first().fill("");
  await expect(page.getByText("在上方搜尋列輸入關鍵字。")).toBeVisible();
  await expect(suggestions).toHaveCount(0);
});

test("the header reranks completed body matches and retains results through a failed year and retry", async ({ page }) => {
  const assets = buildSearchAssets(content(
    article("new", 2026, { title: "Needle recent", markdown: "recent" }),
    article("old", 2024, { title: "Needle older", markdown: "x".repeat(180) + " needle" }),
  ));
  let olderAttempts = 0;
  const requests = await mockSearch(page, assets, async (route, json, year) => {
    if (year === 2024 && ++olderAttempts === 1) await route.fulfill({ status: 503, body: "unavailable" });
    else await route.fulfill({ contentType: "application/json", body: json });
  });
  await page.goto("");
  await page.getByRole("searchbox").first().fill("needle");
  const preview = page.locator(".search-preview");
  const status = preview.getByRole("status");
  await expect(status).toHaveAttribute("data-search-phase", "body-error");
  await expect(status).toContainText("目前 2 篇符合");
  await expect(status).toContainText("結果尚未完整");
  await expect(preview.locator("li a").first()).toHaveText("Needle recent");
  await expect(preview.getByRole("button", { name: "重新載入頁面" })).toBeVisible();
  await preview.getByRole("button", { name: "重試搜尋" }).click();
  await expect(status).toHaveAttribute("data-search-phase", "complete");
  await expect(status).toHaveText("2 篇符合");
  await expect(preview.locator("li a").first()).toHaveText("Needle older");
  expect(requests.filter((url) => url.endsWith("/search-metadata.json"))).toHaveLength(1);
  expect(requests.filter((url) => url.includes("/2026-"))).toHaveLength(1);
  expect(requests.filter((url) => url.includes("/2024-"))).toHaveLength(2);
});

test("header and search page share downloads across client navigation and keep query history working", async ({ page }) => {
  const assets = buildSearchAssets(content(...Array.from({ length: 6 }, (_, i) => article(`post${i}`, 2026, { title: `Needle ${i}` }))));
  const pending = gate();
  const requests = await mockSearch(page, assets, async (route, json) => {
    await pending.promise;
    await route.fulfill({ contentType: "application/json", body: json });
  });
  try {
    await page.goto("");
    const box = page.getByRole("searchbox").first();
    await box.fill("needle");
    await page.locator(".search-preview").getByRole("link", { name: "查看全部 6 篇" }).click();
    await expect(page).toHaveURL(/\/search\/\?q=needle/);
    await expect(page.locator("main .article-list li")).toHaveCount(6);
    await expect(page.locator("main [role=status]")).toHaveAttribute("data-search-phase", "bodies");
    expect(requests).toHaveLength(2);
    pending.release();
    await expect(page.locator("main [role=status]")).toHaveText("6 篇符合");
    await box.fill("needle 3");
    await expect(page).toHaveURL(/q=needle%203/);
    await expect(page.locator("main .article-list li")).toHaveCount(1);
    await page.evaluate(() => {
      history.pushState(null, "", "?q=needle");
      dispatchEvent(new PopStateEvent("popstate"));
    });
    await expect(box).toHaveValue("needle");
    await expect(page.locator("main .article-list li")).toHaveCount(6);
    expect(requests).toHaveLength(2);
  } finally {
    pending.release();
  }
});

test("metadata failures can retry and the reload control navigates without starting another retry", async ({ page }) => {
  let attempts = 0;
  const empty = buildSearchAssets(content()).metadataJson;
  await page.route("**/search-metadata.json", async (route) => {
    attempts++;
    await route.fulfill(attempts <= 2
      ? { status: 503, body: "unavailable" }
      : { contentType: "application/json", body: empty });
  });
  await page.goto("");
  const box = page.getByRole("searchbox").first();
  await box.fill("needle");
  const preview = page.locator(".search-preview");
  await expect(preview.getByRole("status")).toHaveAttribute("data-search-phase", "metadata-error");
  await expect(preview.getByRole("status")).not.toContainText("0 篇符合");
  await preview.getByRole("button", { name: "重試搜尋" }).click();
  await expect.poll(() => attempts).toBe(2);
  await expect(preview.getByRole("status")).toHaveAttribute("data-search-phase", "metadata-error");
  await Promise.all([
    page.waitForEvent("framenavigated", (frame) => frame === page.mainFrame()),
    preview.getByRole("button", { name: "重新載入頁面" }).click(),
  ]);
  expect(attempts).toBe(2);
  await page.waitForLoadState("load");
  await box.fill("needle");
  await expect(preview.getByRole("status")).toHaveAttribute("data-search-phase", "complete");
  await expect(preview.getByRole("status")).toHaveText("0 篇符合");
  expect(attempts).toBe(3);
});

test("the search page shows a snippet around the match, and the header dropdown highlights titles only", async ({ page }) => {
  const assets = buildSearchAssets(content(
    article("hit", 2026, { title: "Needle recipes", markdown: "x".repeat(200) + " Needle in the Body " + "y".repeat(200) }),
  ));
  await mockSearch(page, assets, (route, json) => route.fulfill({ contentType: "application/json", body: json }));
  await page.goto("search/?q=needle");
  const item = page.locator("main .article-list li");
  await expect(item).toHaveCount(1);
  await expect(item.locator("a mark")).toHaveText("Needle");
  await expect(item.locator(".snippet")).toContainText("…");
  await expect(item.locator(".snippet mark")).toHaveText("Needle");
  await expect(item.locator(".snippet")).toContainText("in the Body");

  await page.goto("");
  await page.getByRole("searchbox").first().fill("needle");
  const preview = page.locator(".search-preview");
  await expect(preview.locator("li a mark")).toHaveText("Needle");
  await expect(preview.locator(".snippet")).toHaveCount(0);
});

test("results that arrive after the page move nothing the reader sees", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 823 });
  await page.addInitScript(() => {
    (window as unknown as { shift: number }).shift = 0;
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) (window as unknown as { shift: number }).shift += (e as unknown as { value: number }).value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto("search/?q=static");
  await expect(page.locator(".article-list li").first()).toBeVisible();
  await page.waitForTimeout(200);
  expect(await page.evaluate(() => (window as unknown as { shift: number }).shift)).toBeLessThan(0.02);
});

test("search results can be narrowed to one topic, until a new query has none in it", async ({ page }) => {
  const assets = buildSearchAssets(content(
    article("a", 2026, { title: "Needle one" }),
    article("b", 2026, { title: "Needle two" }),
    article("c", 2026, { title: "Needle three", topic: { slug: "frontend" as Slug, name: "Frontend" } }),
  ));
  await mockSearch(page, assets, (route, json) => route.fulfill({ contentType: "application/json", body: json }));
  await page.goto("search/?q=needle");
  const filter = page.getByRole("group", { name: "依主題篩選結果" });
  const results = page.locator("main .article-list li");
  await expect(filter.getByRole("button")).toHaveText(["全部3", "Backend2", "Frontend1"]);
  await filter.getByRole("button", { name: /Frontend/ }).click();
  await expect(filter.getByRole("button", { pressed: true })).toHaveText("Frontend1");
  await expect(results).toHaveCount(1);
  await expect(page.locator("main [role=status]")).toHaveText("1 篇符合");
  await page.getByRole("searchbox").first().fill("needle t");
  await expect(results).toHaveCount(1);
  await page.getByRole("searchbox").first().fill("needle one");
  await expect(results).toHaveText(/Needle one/);
  await expect(filter.getByRole("button", { pressed: true })).toHaveText("全部1");
  await page.getByRole("searchbox").first().fill("needle");
  await expect(filter.getByRole("button", { pressed: true })).toHaveText("全部3");
});

test("the search box offers earlier searches, by keyboard too, until they are cleared", async ({ page }) => {
  await page.goto("");
  const box = page.getByRole("searchbox").first();
  const recent = page.locator(".recent-searches");
  await box.focus();
  await expect(recent).toHaveCount(0);
  await box.fill("fastapi");
  await page.locator(".search-preview li a").first().click();
  await expect(page).toHaveURL(/\/posts\//);
  await page.goto("search/?q=static");
  await page.locator("main .article-list li a").first().click();
  await expect(page).toHaveURL(/\/posts\//);

  await box.focus();
  await expect(recent.locator("li")).toHaveText(["static", "fastapi"]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(box).toHaveValue("fastapi");
  await expect(box).toBeFocused();
  await expect(page.locator(".search-preview li a").first()).toBeVisible();

  await box.fill("");
  await recent.getByRole("button", { name: "清除" }).click();
  await expect(recent).toHaveCount(0);
  await page.reload();
  await box.focus();
  await expect(recent).toHaveCount(0);
});

test("topics found in older years join the filter without a second row, and their focus rings are whole", async ({ page }) => {
  const names = ["Backend", "Frontend", "Databases", "Networking", "Career"];
  const assets = buildSearchAssets(content(
    ...names.map((name, i) => article(name, 2026 - i, { title: name, topic: { slug: name.toLowerCase() as Slug, name }, markdown: "x".repeat(180) + " needle" })),
  ));
  const older = gate();
  await mockSearch(page, assets, async (route, json, year) => {
    if (year < 2026) await older.promise;
    await route.fulfill({ contentType: "application/json", body: json });
  });
  try {
    await page.setViewportSize({ width: 390, height: 800 });
    await page.goto("search/?q=needle");
    const filter = page.getByRole("group", { name: "依主題篩選結果" });
    await expect(filter.getByRole("button")).toHaveCount(2);
    const { height } = (await filter.boundingBox())!;
    older.release();
    await expect(filter.getByRole("button")).toHaveCount(6);
    expect((await filter.boundingBox())!.height).toBe(height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    for (const button of await filter.getByRole("button").all()) {
      await button.focus();
      const clear = await button.evaluate((el) => {
        const box = el.closest("ul")!.getBoundingClientRect();
        const { top, right, bottom, left } = el.getBoundingClientRect();
        const style = getComputedStyle(el);
        const ring = parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
        return Math.min(top - box.top, box.right - right, box.bottom - bottom, left - box.left) - ring;
      });
      expect(clear).toBeGreaterThanOrEqual(0);
    }

    // A press on a chip cut off by the row's edge, or near the top of the scrolled page, still picks it, and the page stays.
    await page.setViewportSize({ width: 390, height: 300 });
    await filter.locator("ul").evaluate((ul) => ul.scrollTo(0, 0));
    await filter.evaluate((el) => scrollTo(0, el.getBoundingClientRect().top + scrollY - 60));
    const cut = await filter.locator("ul").evaluate((ul) => {
      const edge = ul.getBoundingClientRect().right;
      const button = [...ul.querySelectorAll("button")].find((b) => b.getBoundingClientRect().right > edge)!;
      const { left, top, height } = button.getBoundingClientRect();
      return { name: button.firstChild!.textContent!, x: Math.max(left + 2, edge - 3), y: top + height / 2 };
    });
    const y = await page.evaluate(() => scrollY);
    await page.mouse.click(cut.x, cut.y);
    await expect(filter.getByRole("button", { pressed: true })).toHaveText(new RegExp(cut.name));
    expect(await page.evaluate(() => scrollY)).toBe(y);
  } finally {
    older.release();
  }
});

test("a search made with Enter is offered at once when the box is emptied", async ({ page }) => {
  await page.goto("search/");
  const box = page.getByRole("searchbox").first();
  await box.fill("fastapi");
  await box.press("Enter");
  await box.fill("");
  await expect(page.locator(".recent-searches li")).toHaveText(["fastapi"]);
});

test("Escape that ends an input method's composition leaves the results open", async ({ page }) => {
  await page.goto("");
  const box = page.getByRole("searchbox").first();
  await box.fill("fastapi");
  const preview = page.locator(".search-preview li a").first();
  await expect(preview).toBeVisible();
  await box.evaluate((el) => el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", isComposing: true, bubbles: true })));
  await expect(preview).toBeVisible();
  await box.press("Escape");
  await expect(preview).toBeHidden();
});

test("many results show 50 at a time, and a new query starts again", async ({ page }) => {
  const articles = Array.from({ length: 101 }, (_, i) => article(`n${i}`, 2026, { title: `Needle ${i}` }));
  await mockSearch(page, buildSearchAssets(content(...articles)), (route, json) => route.fulfill({ contentType: "application/json", body: json }));
  await page.goto("search/?q=needle");
  await expect(page.locator("main [role=status]")).toHaveText("101 篇符合");
  const rows = page.locator("main .article-list li");
  const more = page.getByRole("button", { name: "顯示更多" });
  await expect(rows).toHaveCount(50);
  await expect(more).toHaveText("顯示更多（還有 51 篇）");
  await more.click();
  await expect(rows).toHaveCount(100);
  await more.click();
  await expect(rows).toHaveCount(101);
  await expect(more).toHaveCount(0);
  await expect(rows.last().getByRole("link")).toBeFocused();
  // Back from an article finds the list as long as the reader left it, and so the same place in it.
  const left = await page.evaluate(() => scrollY);
  expect(left).toBeGreaterThan(0);
  await page.getByRole("link", { name: "關於" }).first().click();
  await expect(page).toHaveURL(/\/about\/$/);
  await page.goBack();
  await expect(rows).toHaveCount(101);
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(left);
  await page.getByRole("searchbox").first().fill("needl");
  await expect(rows).toHaveCount(50);
});
