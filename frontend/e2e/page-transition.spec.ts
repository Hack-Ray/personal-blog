import { type Page, expect, test } from "@playwright/test";

/** Records what each view transition animates, as "::view-transition-…(name)". */
async function recordTransitions(page: Page) {
  await page.evaluate(() => {
    const start = document.startViewTransition.bind(document);
    const seen: string[][] = [];
    Object.assign(window, { seen });
    document.startViewTransition = (update) => {
      const transition = start(update);
      transition.ready.then(() => {
        const effects = document.getAnimations().map((a) => a.effect as KeyframeEffect);
        seen.push(effects.filter((e) => e.getTiming().duration !== 0).map((e) => e.pseudoElement ?? ""));
      });
      return transition;
    };
  });
  return () => page.evaluate(() => (window as unknown as { seen: string[][] }).seen);
}

const openPinned = async (page: Page) => {
  await page.locator(".pinned-card .post-link").first().click();
  await expect(page.locator(".article-header")).toBeVisible();
};

test("opening an article fades the page and moves its image from the card to the top", async ({ page }) => {
  await page.goto("./");
  const transitions = await recordTransitions(page);
  await openPinned(page);
  await expect.poll(async () => (await transitions()).length).toBe(1);
  const [animated] = await transitions();
  expect(animated!.filter((name) => name.startsWith("::view-transition-group(cover-"))).toHaveLength(1);
  expect(animated).toContain("::view-transition-old(root)");
});

test("nothing moves between pages for readers who prefer reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  const transitions = await recordTransitions(page);
  await openPinned(page);
  await expect.poll(transitions).toEqual([[]]);
});

test("going back keeps the scroll position the reader left", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 600 });
  await page.goto("./");
  const link = page.locator(".article-card .post-link").last();
  await link.scrollIntoViewIfNeeded();
  await page.evaluate(() => scrollBy(0, 200));
  const left = await page.evaluate(() => scrollY);
  expect(left).toBeGreaterThan(200);
  await link.click();
  await expect(page.locator(".article-header")).toBeVisible();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
  await page.goBack();
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(left);
});
