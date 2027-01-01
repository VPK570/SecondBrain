import type { Page } from "@playwright/test";
import { expect, open, test } from "./app";
import { id } from "./fake/sample";

/** Every page, with something from the sample data that has to be on it. */
const PAGES: [name: string, path: string, shows: string][] = [
  ["today", "/today", "DBMS assignment"],
  ["calendar", "/calendar", "Project call"],
  ["notes", "/notes", "Hostel wifi"],
  ["more", "/more", "Appearance"],
  ["tasks", "/tasks", "Outline blog post"],
  ["projects", "/projects", "College"],
  ["project", `/project?id=${id("project", 1)}`, "Prepare viva answers"],
  ["habits", "/habits", "Read 20 pages"],
  ["study", "/study", "Operating systems"],
  ["done", "/done", "Water the plants"],
  ["week", "/week", "Renew library books"],
  ["inbox", "/inbox", "Look into cheap standing desks"],
  ["review", "/review", "Book train tickets"],
  ["settings", "/settings", "Google Calendar"],
];

const SIZES = [
  { width: 360, height: 740 },
  { width: 412, height: 892 },
  { width: 1280, height: 800 },
];

/** Anything wider than the screen, apart from strips that are meant to scroll sideways. */
const tooWide = (page: Page) =>
  page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const scrolls = (el: Element | null): boolean =>
      el !== null && (["auto", "scroll", "hidden", "clip"].includes(getComputedStyle(el).overflowX) || scrolls(el.parentElement));
    const found = Array.from(document.querySelectorAll("main *"))
      .filter((el) => el.getBoundingClientRect().right > width + 1 && !scrolls(el.parentElement))
      .map((el) => `${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 40)}"`);
    const main = document.querySelector("main")!;
    if (document.documentElement.scrollWidth > width) found.push("the page");
    if (main.scrollWidth > main.clientWidth + 1) found.push("main");
    return found;
  });

for (const theme of ["dark", "light"] as const) {
  for (const size of SIZES) {
    test(`every page fits ${size.width} px, ${theme}`, async ({ page }, info) => {
      test.setTimeout(process.env.CI ? 120_000 : 400_000);
      await page.setViewportSize(size);
      await page.addInitScript((value) => localStorage.setItem("sb-theme", value), theme);
      for (const [name, path, shows] of PAGES) {
        await test.step(name, async () => {
          await open(page, path);
          await expect(page.locator("main").getByText(shows).filter({ visible: true }).first()).toBeVisible();
          await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
          await expect(page.getByRole("alert").filter({ hasText: "Try again" })).toHaveCount(0);
          expect.soft(await tooWide(page), `${name} is too wide`).toEqual([]);
          await page.screenshot({ path: info.outputPath(`${name}.png`), animations: "disabled" });
        });
      }
    });
  }
}

test("the sign-in page works without a session", async ({ page, context }) => {
  await context.clearCookies();
  await page.goto("/login");
  await expect(page.getByRole("button", { name: /google/i })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test("old addresses still lead somewhere", async ({ page }) => {
  await page.goto("/analytics");
  await expect(page).toHaveURL(/\/done$/);
  await page.goto(`/projects/${id("project", 2)}`);
  await expect(page).toHaveURL(/\/project\?id=/);
  await expect(page.getByText("Buy printer paper")).toBeVisible();
});
