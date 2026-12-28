import type { Page } from "@playwright/test";
import { expect, goOffline, goOnline, open, otherProblems, test } from "./app";
import { day, id } from "./fake/sample";

// Losing the connection while a page is open. offline.spec.ts opens pages without one.
test.use({ viewport: { width: 1366, height: 768 } });

const note = (page: Page) => page.getByRole("complementary").getByRole("status");

test("a day goes on without a connection, and is saved when it is back", async ({ page, server, problems }) => {
  const { tables } = server.db;
  const paper = () => tables.tasks.find((row) => row.title === "Buy printer paper")!;
  const running = () => tables.focus_sessions.filter((row) => row.ended_at === null);
  await open(page, "/today");
  await expect(note(page)).toBeEmpty();
  await goOffline(page, server);
  await expect(note(page)).toHaveText("Offline. You can keep going.");

  await page.getByRole("button", { name: "Finish Buy printer paper" }).click();
  const stretch = page.getByRole("button", { name: /^Stretch/ });
  await stretch.click();
  await expect(stretch).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Back to focus" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Finish Buy printer paper" })).toHaveCount(0);
  await expect(note(page)).toHaveText("Offline. 3 changes will be sent later.");
  expect([paper().status, running().length]).toEqual(["todo", 0]);

  await goOnline(page, server);
  await expect.poll(() => paper().status).toBe("done");
  await expect.poll(running).toMatchObject([{ task_id: id("task", 1) }]);
  await expect.poll(() => tables.habit_logs.filter((row) => row.logged_date === day(0))).toMatchObject([{ habit_id: id("habit", 2) }]);
  await expect(note(page)).toBeEmpty();
  await expect(stretch).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Finish Buy printer paper" })).toHaveCount(0);
  await expect(page.getByText("Back online, 3 things saved")).toBeVisible();
  expect(otherProblems(problems)).toEqual([]);
});

test("a repeating task that was finished offline makes the next one later", async ({ page, server, problems }) => {
  const bills = () => server.db.tables.tasks.filter((row) => row.title === "Pay the hostel mess bill");
  await open(page, "/tasks");
  await goOffline(page, server);
  await page.getByRole("button", { name: "Finish Pay the hostel mess bill" }).click();
  await expect(page.getByText(/^Done\. Next one:/)).toBeVisible();
  await expect(note(page)).toHaveText("Offline. 1 change will be sent later.");
  await goOnline(page, server);
  await expect.poll(() => bills().map((row) => row.status).sort()).toEqual(["done", "todo"]);
  await expect(page.getByRole("button", { name: "Finish Pay the hostel mess bill" })).toBeVisible();
  expect(bills()).toHaveLength(2);
  expect(otherProblems(problems)).toEqual([]);
});

test("a task that was added offline can be changed and deleted before it is sent", async ({ page, server, problems }) => {
  const named = (title: string) => server.db.tables.tasks.filter((row) => row.title === title);
  await open(page, "/tasks");
  await goOffline(page, server);
  const box = page.getByRole("textbox", { name: "Add a task" });
  for (const title of ["Buy milk", "Buy bread"]) {
    await box.fill(title);
    await page.keyboard.press("Enter");
    await expect(page.getByRole("button", { name: `Finish ${title}` })).toBeVisible();
  }
  await page.getByRole("button", { name: /^Buy milk/ }).click();
  const sheet = page.getByRole("dialog", { name: "Task" });
  await sheet.getByLabel("Project").selectOption({ label: "College" });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Finish Buy bread" }).click();
  await goOnline(page, server);
  await expect.poll(() => named("Buy milk")).toMatchObject([{ project_id: id("project", 1), status: "todo" }]);
  await expect.poll(() => named("Buy bread")).toMatchObject([{ status: "done" }]);
  await expect(note(page)).toBeEmpty();
  expect(otherProblems(problems)).toEqual([]);
});

test("changes are sent as soon as the server answers, also when the browser never noticed it was gone", async ({ page, server, problems }) => {
  const paper = () => server.db.tables.tasks.find((row) => row.title === "Buy printer paper")!;
  const finish = page.getByRole("button", { name: "Finish Buy printer paper" });
  await open(page, "/tasks");
  // Like Wi-Fi without internet: there is a network, so no "online" event follows either.
  server.isOffline = true;
  await finish.click();
  await expect(finish).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("button", { name: "Finish Call the bank" })).toBeVisible();
  await expect(finish).toHaveCount(0);
  expect(paper().status).toBe("todo");
  server.isOffline = false;
  await expect.poll(() => paper().status).toBe("done");
  await expect(note(page)).toBeEmpty();
  await expect(finish).toHaveCount(0);
  expect(otherProblems(problems)).toEqual([]);
});
