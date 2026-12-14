import { test, expect } from "@playwright/test";

const MOBILE_WIDTHS = [320, 390];

test.describe.configure({ timeout: 120_000 });

test.describe("Mobile navigation", () => {
  for (const width of MOBILE_WIDTHS) {
    test(`${width}px shows five usable bottom-nav actions`, async ({ page }) => {
      await page.setViewportSize({ width, height: 700 });
      await page.goto("/");

      const nav = page.getByRole("navigation", { name: "Mobile navigation" });
      await expect(nav).toBeVisible();

      const actions = nav.locator("a, button");
      await expect(actions).toHaveCount(5);

      for (const action of await actions.all()) {
        await expect(action).toBeVisible();
        const box = await action.boundingBox();
        expect(box).not.toBeNull();
        expect(box!.width).toBeGreaterThanOrEqual(44);
        expect(box!.height).toBeGreaterThanOrEqual(44);
        expect(box!.x).toBeGreaterThanOrEqual(0);
        expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
      }

      const paddingBottom = await page
        .locator("main")
        .evaluate((el) => parseFloat(getComputedStyle(el).paddingBottom));
      expect(paddingBottom).toBeGreaterThanOrEqual(64);
    });
  }

  test("active route has a visible non-color indicator", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/today");

    const nav = page.getByRole("navigation", { name: "Mobile navigation" });
    const today = nav.getByRole("link", { name: "Today" });

    await expect(today).toHaveAttribute("aria-current", "page");
    await expect(
      today.locator('[data-testid="mobile-nav-active-indicator"]')
    ).toBeVisible();
  });

  test("capture opens a dialog and does not navigate", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/today");

    const nav = page.getByRole("navigation", { name: "Mobile navigation" });
    await nav.getByRole("button", { name: "Capture" }).click();

    await expect(page.getByRole("dialog", { name: "Quick Capture" })).toBeVisible();
    await expect(page).toHaveURL(/\/today$/);

    await page.getByRole("button", { name: "Close Quick Capture" }).click();
    await expect(page.getByRole("dialog", { name: "Quick Capture" })).toHaveCount(0);
  });

  test("more opens the hub with every secondary destination", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/today");

    const nav = page.getByRole("navigation", { name: "Mobile navigation" });
    await nav.getByRole("link", { name: "More" }).click();
    await expect(page).toHaveURL(/\/more$/);

    for (const name of [
      "Habits & Rhythms",
      "Study & Flashcards",
      "All Tasks",
      "Weekly Review",
      "Calm Insights & Analytics",
      "Data & Settings",
    ]) {
      await expect(page.getByRole("link", { name })).toBeVisible();
    }

    await page.getByRole("link", { name: "Habits & Rhythms" }).click();
    await expect(page).toHaveURL(/\/habits$/, { timeout: 15_000 });
  });

  test("mobile avatar opens the more hub", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/today");

    await page.getByRole("link", { name: "Open profile details" }).click();
    await expect(page).toHaveURL(/\/more$/);
  });
});
