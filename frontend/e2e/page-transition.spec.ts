import { type Page, expect, test } from "@playwright/test";

/** Records every animation of a page change: the pseudo-elements of a view transition, and "main" for the page's fade. */
async function recordAnimations(page: Page) {
  await page.evaluate(() => {
    const seen: string[] = [];
    Object.assign(window, { seen });
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = (update) => {
      const transition = start(update);
      transition.ready.then(() => {
        const effects = document.getAnimations().map((a) => a.effect as KeyframeEffect);
        seen.push(...effects.filter((e) => e.pseudoElement && e.getTiming().duration !== 0).map((e) => e.pseudoElement!));
      });
      return transition;
    };
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      if (this.parentElement?.id === "main") seen.push("main");
      return animate.apply(this, args);
    };
  });
  return () => page.evaluate(() => (window as unknown as { seen: string[] }).seen);
}

const openPinned = async (page: Page) => {
  await page.locator(".pinned-card .post-link").first().click();
  await expect(page.locator(".article-header")).toBeVisible();
};

test("opening an article fades the page in and moves its image from the card to the top", async ({ page }) => {
  await page.goto("./");
  const animations = await recordAnimations(page);
  await openPinned(page);
  await expect.poll(async () => (await animations()).filter((name) => name.startsWith("::view-transition-group(cover-"))).toHaveLength(1);
  expect(await animations()).toContain("main");
});

test("nothing moves between pages for readers who prefer reduced motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./");
  const animations = await recordAnimations(page);
  await openPinned(page);
  await page.evaluate(() => document.activeViewTransition?.finished);
  expect(await animations()).toEqual([]);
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

test("a link opens when it is clicked while the page is still changing", async ({ page }) => {
  await page.goto("./");
  // A slower image, so that the click surely lands while it moves.
  await page.addStyleTag({ content: "::view-transition-group(.cover) { animation-duration: 2s !important }" });
  await openPinned(page);
  const moving = () => page.evaluate(() => document.getAnimations().some((a) => (a.effect as KeyframeEffect).pseudoElement?.includes("cover-")));
  await expect.poll(moving).toBe(true);
  const target = await page.locator("header nav").getByRole("link", { name: "關於" }).boundingBox();
  await page.mouse.click(target!.x + target!.width / 2, target!.y + target!.height / 2);
  expect(await moving()).toBe(true);
  await expect(page).toHaveURL(/\/about\/$/);
});
