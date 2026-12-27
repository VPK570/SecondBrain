import type { Page } from "@playwright/test";
import { expect, goOffline, goOnline, open, otherProblems, test } from "./app";
import { id } from "./fake/sample";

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

/** Today itself loads some of these. The rest, such as the month in the calendar, follows a few seconds later. */
const LISTS = ["tasks", "projects", "notes", "habits", "habitLogs", "inbox_items", "focus_sessions"].concat(
  ["subjects", "topics", "studySessions", "assessments", "assignments"],
  "calendarEvents:month"
);

/** Which of LISTS aren't on the device yet. */
async function missingLists(page: Page) {
  const saved = (await savedLists(page)).map((key) => (/^calendarEvents:.*:42$/.test(key) ? "calendarEvents:month" : key.split(":")[0]));
  return LISTS.filter((name) => !saved.includes(name));
}

/** Opens only Today, and waits until the app has put away the rest by itself. */
async function visitOnce(page: Page) {
  await open(page, "/today");
  await expect.poll(async () => (await cached(page, "pages")).length, { timeout: 30_000 }).toBeGreaterThan(14);
  await expect.poll(() => missingLists(page), { timeout: 30_000 }).toEqual([]);
}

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
    [`/project?id=${id("project", 1)}`, "Prepare viva answers"],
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

test("changes made offline survive a reload, and are sent once there is a connection", async ({ page, server, problems }) => {
  const paper = () => server.db.tables.tasks.find((row) => row.title === "Buy printer paper")!;
  const milk = () => server.db.tables.tasks.filter((row) => row.title === "Buy milk");
  await visitOnce(page);
  await goOffline(page, server);
  await page.goto("/tasks");
  await page.getByRole("button", { name: "Finish Buy printer paper" }).click();
  await page.getByRole("textbox", { name: "Add a task" }).fill("Buy milk");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Finish Buy milk" })).toBeVisible();

  await page.goto("/today");
  await page.goto("/tasks");
  await expect(page.getByRole("button", { name: "Finish Buy milk" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Finish Buy printer paper" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add. 2 waiting to sync" })).toBeVisible();
  expect([paper().status, milk().length]).toEqual(["todo", 0]);

  await goOnline(page, server);
  await expect.poll(() => paper().status).toBe("done");
  await expect.poll(() => milk().length).toBe(1);
  await expect(page.getByRole("button", { name: "Add", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Finish Buy milk" })).toBeVisible();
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
  // Some script files have /api/ in their name too, further on.
  expect(all.filter((url) => /^\/api\//.test(new URL(url).pathname) || url.includes("supabase"))).toEqual([]);

  await page.goto("/more");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);
  expect(await savedLists(page)).toEqual([]);
  expect(await cached(page, "pages")).toEqual([]);
});
