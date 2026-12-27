import type { Page } from "@playwright/test";
import { expect, open, test } from "./app";
import { at, day, id, NOW } from "./fake/sample";

test.use({ viewport: { width: 1366, height: 768 } });

const later = (minutes: number, seconds = 0) => new Date(Date.parse(NOW) + (minutes * 60 + seconds) * 1000);
const zen = (page: Page) => page.getByRole("dialog", { name: /^Focus on/ });

test("the home page shows the whole day without scrolling", async ({ page }) => {
  await open(page, "/today");
  const line = page.getByRole("list", { name: "Your day" });
  await expect(line.getByRole("button", { name: "Finish DSA problem set, 4:00 pm, on now" })).toBeVisible();
  await expect(line.getByRole("button", { name: "Project call, 5:15 pm" })).toBeVisible();
  const todo = page.getByRole("region", { name: "To do" });
  await expect(todo.getByText("DBMS assignment")).toBeVisible();
  await expect(todo.getByText("Late, Mon")).toBeVisible();
  const soon = page.getByRole("region", { name: "Coming up" });
  await expect(soon.getByText("Dentist")).toBeVisible();
  await expect(soon.getByText("Operating systems exam")).toBeAttached();
  for (const height of [768, 650]) {
    await page.setViewportSize({ width: 1366, height });
    await expect.poll(() => page.locator("main").evaluate((main) => main.scrollHeight - main.clientHeight)).toBeLessThanOrEqual(0);
  }
});

test("tick things off from the home page", async ({ page, server }) => {
  await open(page, "/today");
  await page.getByRole("button", { name: "Finish Buy printer paper" }).click();
  await expect.poll(() => server.db.tables.tasks.find((row) => row.title === "Buy printer paper")?.status).toBe("done");
  const stretch = page.getByRole("button", { name: /^Stretch/ });
  await stretch.click();
  await expect(stretch).toHaveAttribute("aria-pressed", "true");
  await expect.poll(() => server.db.tables.habit_logs.filter((row) => row.logged_date === day(0))).toMatchObject([{ habit_id: id("habit", 2) }]);
  await page.getByRole("button", { name: "Move 1 late to today" }).click();
  await expect(page.getByText("Late, Mon")).toHaveCount(0);
});

test("Start opens the focus page, and leaving it keeps the timer", async ({ page, server }) => {
  const sessions = () => server.db.tables.focus_sessions.filter((row) => row.ended_at === null);
  await open(page, "/today");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(zen(page).getByRole("heading", { name: "Finish DSA problem set" })).toBeVisible();
  await expect.poll(sessions).toMatchObject([{ task_id: id("task", 1) }]);

  await page.clock.setFixedTime(later(12, 4));
  await expect(zen(page).getByText("12:04")).toBeVisible();
  await expect(zen(page).getByText("12 stars out")).toBeVisible();
  await expect(page).toHaveTitle("12:04 Finish DSA problem set");
  // Its time runs until 5:00 pm.
  await zen(page).getByText("12:04").click();
  await expect(zen(page).getByText("25:56")).toBeVisible();
  await expect(zen(page).getByText("left until 5:00 pm")).toBeVisible();
  await expect(zen(page).getByText("Project call is at 5:15 pm")).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(zen(page)).toHaveCount(0);
  expect(sessions()).toHaveLength(1);
  await page.getByRole("button", { name: "Back to focus" }).click();
  await zen(page).getByRole("button", { name: "Done" }).click();
  await expect(zen(page)).toHaveCount(0);
  await expect.poll(sessions).toEqual([]);
  await expect.poll(() => server.db.tables.tasks.find((row) => row.id === id("task", 1))?.status).toBe("done");
  expect(server.db.tables.focus_sessions.filter((row) => row.ended_at === later(12, 4).toISOString())).toHaveLength(1);
});

test("the Back button leaves the focus page, not the app", async ({ page }) => {
  await open(page, "/today");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(zen(page)).toBeVisible();
  await page.goBack();
  await expect(zen(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/today$/);
  await expect(page.getByRole("button", { name: "Back to focus" })).toBeVisible();
});

test("a timer started in a task opens it too, with the task's steps", async ({ page, server }) => {
  await open(page, "/tasks");
  await page.getByRole("button", { name: /^Outline blog post/ }).click();
  await page.getByRole("dialog", { name: "Task" }).getByRole("button", { name: "Start timer" }).click();
  await expect(zen(page).getByRole("checkbox", { name: "Pick a topic" })).toBeChecked();
  await zen(page).getByRole("checkbox", { name: "Write the headings" }).click();
  await expect(zen(page).getByRole("checkbox", { name: "Write the headings" })).toBeChecked();
  await expect
    .poll(() => server.db.tables.tasks.find((row) => row.title === "Outline blog post")?.checklist)
    .toMatchObject([{ done: true }, { id: "b", done: true }]);
  await zen(page).getByRole("button", { name: "Stop" }).click();
  await expect(zen(page)).toHaveCount(0);
  await expect.poll(() => server.db.tables.focus_sessions.filter((row) => row.ended_at === null)).toEqual([]);
});

test("a phone keeps its own Today and timer", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 892 });
  await open(page, "/today");
  await expect(page.getByRole("list", { name: "Your day" })).toHaveCount(0);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByText("0:00 focused")).toBeVisible();
  await expect(zen(page)).toHaveCount(0);
});

test("at night the moon is out and nothing is lost", async ({ page }) => {
  await page.clock.setFixedTime(new Date(at(0, "22:40")));
  await open(page, "/today");
  await expect(page.getByRole("button", { name: "Project call, 5:15 pm, over" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});
