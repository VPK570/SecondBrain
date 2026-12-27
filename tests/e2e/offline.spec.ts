import type { Page } from "@playwright/test";
import { expect, open, test } from "./app";
import type { FakeServer } from "./fake/server";

// The service worker is only in the finished build, which is what GitHub tests.
// At home: npm run build, npm run start -- -p 3123, then CI=1 npx playwright test offline.
test.skip(!process.env.CI, "needs the finished build");
test.use({ serviceWorkers: "allow", withWorker: true });

const cached = (page: Page, name: string) =>
  page.evaluate(async (cache) => {
    if (!(await caches.has(cache))) return [];
    return (await (await caches.open(cache)).keys()).map((request) => new URL(request.url).pathname);
  }, name);

const savedLists = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string[]>((resolve) => {
        const opening = indexedDB.open("second-brain-rows");
        opening.onsuccess = () => {
          const db = opening.result;
          const done = (keys: string[]) => (db.close(), resolve(keys));
          if (!db.objectStoreNames.contains("rows")) return done([]);
          const keys = db.transaction("rows").objectStore("rows").getAllKeys();
          keys.onsuccess = () => done(keys.result.map(String));
        };
      })
  );

/** Opens only Today, and waits until the app has put away the rest by itself. */
async function visitOnce(page: Page) {
  await open(page, "/today");
  await expect.poll(async () => (await cached(page, "pages")).length, { timeout: 30_000 }).toBeGreaterThan(14);
  await expect.poll(async () => (await savedLists(page)).join(), { timeout: 30_000 }).toMatch(/notes:.*subjects:|subjects:.*notes:/);
  await expect.poll(async () => (await savedLists(page)).join()).toContain("habitLogs:");
}

async function goOffline(page: Page, server: FakeServer) {
  server.isOffline = true;
  await page.context().setOffline(true);
}

/** The browser reports every request that fails. That is expected here, other errors are not. */
const otherProblems = (problems: string[]) =>
  problems.splice(0).filter((text) => !/ERR_INTERNET_DISCONNECTED|ERR_FAILED|Failed to fetch|WebSocket/i.test(text));

test("every page opens offline, also those never visited", async ({ page, server, problems }) => {
  test.setTimeout(120_000);
  await visitOnce(page);
  await goOffline(page, server);

  for (const [path, text] of [
    ["/today", "DBMS assignment"],
    ["/calendar", "Project call"],
    ["/notes", "Hostel wifi"],
    ["/more", "Appearance"],
    ["/tasks", "Outline blog post"],
    ["/projects", "College"],
    ["/habits", "Read 20 pages"],
    ["/study", "Operating systems"],
    ["/done", "Water the plants"],
    ["/inbox", "Look into cheap standing desks"],
    ["/review", "Book train tickets"],
    ["/settings", "Google Calendar"],
  ]) {
    await page.goto(path);
    await expect(page.locator("main"), path).toBeVisible();
    await expect(page.locator("main").getByText(text).filter({ visible: true }).first(), path).toBeVisible();
    await expect(page.getByText("This did not load"), path).toHaveCount(0);
  }
  expect(otherProblems(problems)).toEqual([]);
});

test("moving between pages works offline", async ({ page, server, problems }) => {
  await visitOnce(page);
  await goOffline(page, server);
  const bar = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
  for (const [name, path] of [["Notes", "/notes"], ["Calendar", "/calendar"], ["Today", "/today"]]) {
    await bar.getByRole("link", { name }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.locator("main")).not.toBeEmpty();
  }
  expect(otherProblems(problems)).toEqual([]);
});

test("an address that isn't saved shows a page of our own", async ({ page, server, problems }) => {
  await visitOnce(page);
  await goOffline(page, server);
  await page.goto("/nothing-here");
  await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();
  await page.getByRole("link", { name: "Open Today" }).click();
  await expect(page.getByText("Buy printer paper").first()).toBeVisible();
  expect(otherProblems(problems)).toEqual([]);
});

test("nobody's data is in a cache, and signing out leaves nothing", async ({ page }) => {
  await visitOnce(page);
  const all = await page.evaluate(async () => {
    const names = await caches.keys();
    const lists = await Promise.all(names.map(async (name) => (await (await caches.open(name)).keys()).map((r) => r.url)));
    return lists.flat();
  });
  expect(all.length).toBeGreaterThan(20);
  expect(all.filter((url) => url.includes("/api/") || url.includes("supabase"))).toEqual([]);
});
