import { expect, open, test } from "./app";
import { at, day, id } from "./fake/sample";

test("the bottom bar opens each page", async ({ page }) => {
  await open(page, "/today");
  const bar = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
  for (const [name, path] of [["Calendar", "/calendar"], ["Notes", "/notes"], ["More", "/more"], ["Today", "/today"]]) {
    await bar.getByRole("link", { name }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(bar.getByRole("link", { name })).toHaveAttribute("aria-current", "page");
  }
});

test("finish a task and take it back", async ({ page, server }) => {
  const task = () => server.db.tables.tasks.find((row) => row.title === "Buy printer paper")!;
  await open(page, "/today");
  await page.getByRole("button", { name: "Finish Buy printer paper" }).click();
  await expect.poll(() => task().status).toBe("done");
  expect(task().completed_at).toBeTruthy();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => task().status).toBe("todo");
  expect(task().completed_at).toBeNull();
  await expect(page.getByRole("button", { name: "Finish Buy printer paper" })).toBeVisible();
});

test("a repeating task makes the next one", async ({ page, server }) => {
  await open(page, "/tasks");
  await page.getByRole("button", { name: "Finish Pay the hostel mess bill" }).click();
  await expect.poll(() => server.db.tables.tasks.filter((row) => row.title === "Pay the hostel mess bill").length).toBe(2);
  const next = server.db.tables.tasks.filter((row) => row.title === "Pay the hostel mess bill" && row.status === "todo");
  expect(next).toMatchObject([{ due_date: "2027-02-01", recurrence_rule: "monthly:1" }]);
});

test("tell the box about a task", async ({ page, server }) => {
  await open(page, "/today");
  await page.getByRole("button", { name: "Add", exact: true }).filter({ visible: true }).click();
  const box = page.getByRole("dialog", { name: "Ask Tikk" });
  await box.getByRole("textbox", { name: "Type or talk" }).fill("Call mom tomorrow 5pm");
  await box.getByRole("button", { name: "Send" }).click();
  await expect(box.getByText("Task, tomorrow 5:00 pm")).toBeVisible();
  await expect.poll(() => server.db.tables.tasks.filter((row) => row.title === "Call mom")).toMatchObject([
    { due_date: at(1, "17:00"), user_id: "00000000-0000-4000-8000-000000000001" },
  ]);
});

test("ask the box what to do now", async ({ page }) => {
  await open(page, "/today");
  await page.getByRole("button", { name: "Add", exact: true }).filter({ visible: true }).click();
  const box = page.getByRole("dialog", { name: "Ask Tikk" });
  await box.getByRole("button", { name: "what should I do now?" }).click();
  await expect(box.getByText("Finish DSA problem set")).toBeVisible();
});

test("give a task a time and a project", async ({ page, server }) => {
  const task = () => server.db.tables.tasks.find((row) => row.title === "Buy printer paper")!;
  await open(page, "/tasks");
  await page.getByRole("button", { name: /^Buy printer paper/ }).click();
  const sheet = page.getByRole("dialog", { name: "Task" });
  await sheet.getByLabel("Project").selectOption({ label: "College" });
  await expect.poll(() => task().project_id).toBe(id("project", 1));
  await sheet.getByLabel("Deadline").fill(day(1));
  await sheet.getByLabel("Time").fill("18:30");
  await sheet.getByLabel("Time").blur();
  await expect.poll(() => task().due_date).toBe(at(1, "18:30"));
});

test("a note is still there after a reload", async ({ page, server }) => {
  await open(page, "/notes");
  await page.getByRole("button", { name: "New note" }).click();
  const sheet = page.getByRole("dialog", { name: "Note" });
  await sheet.getByLabel("Title").fill("Locker");
  await sheet.getByLabel("Note", { exact: true }).fill("Third row, number 214");
  await expect.poll(() => server.db.tables.notes.find((row) => row.title === "Locker")?.body).toBe("Third row, number 214");
  await page.reload();
  await expect(page.getByText("Third row, number 214")).toBeVisible();
  expect(server.db.tables.notes.filter((row) => row.title === "Locker")).toHaveLength(1);
});

test("a note survives closing the page straight after typing", async ({ page, server }) => {
  await open(page, "/notes");
  await page.getByRole("button", { name: "New note" }).click();
  await page.getByRole("dialog", { name: "Note" }).getByLabel("Note", { exact: true }).fill("Bus 14 leaves at ten past");
  await page.goto("/today");
  await expect.poll(() => server.db.tables.notes.filter((row) => row.body === "Bus 14 leaves at ten past").length).toBe(1);
});

test("add a calendar event", async ({ page, server }) => {
  await open(page, "/calendar");
  await page.getByRole("button", { name: /^Add at 9(:00)? pm/ }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Event", exact: true }).click();
  await sheet.getByLabel("Name").fill("Movie with Anu");
  await sheet.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("button", { name: /^Movie with Anu, event/ })).toBeVisible();
  expect(server.events.filter((event) => event.title === "Movie with Anu")).toMatchObject([
    { start: at(0, "21:00"), allDay: false, calendarId: "primary" },
  ]);
});

test("tick a habit", async ({ page, server }) => {
  const today = () => server.db.tables.habit_logs.filter((row) => row.logged_date === day(0));
  await open(page, "/habits");
  await page.getByRole("button", { name: "Finish Stretch" }).click();
  await expect.poll(today).toMatchObject([{ habit_id: id("habit", 2), count: 1 }]);
  await expect(page.getByRole("button", { name: "Reopen Stretch" })).toBeVisible();
});

test("search finds a note and opens it", async ({ page }) => {
  await open(page, "/today");
  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog", { name: "Search" });
  await search.getByLabel("Search everything").fill("wifi");
  await search.getByText("Hostel wifi").click();
  await expect(page.getByRole("dialog", { name: "Note" }).getByLabel("Title")).toHaveValue("Hostel wifi");
});

test("a tapped reminder opens its task", async ({ page }) => {
  await open(page, `/today?task=${id("task", 3)}`);
  await expect(page.getByRole("dialog", { name: "Task" }).getByLabel("Name")).toHaveValue("Call the bank");
  await expect(page).toHaveURL(/\/today$/);
});

test.describe("when a list can't load", () => {
  test("it says so instead of looking empty", async ({ page, server, problems }) => {
    server.db.broken.tasks = { status: 500, code: "XX000", message: "the server is down" };
    await page.goto("/tasks");
    await expect(page.getByText("This did not load")).toBeVisible();
    delete server.db.broken.tasks;
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByText("Outline blog post")).toBeVisible();
    // The browser itself reports the failed request.
    expect(problems.splice(0).filter((text) => !text.includes("500"))).toEqual([]);
  });

  test("it names the database update that is missing", async ({ page, server, problems }) => {
    server.db.broken.notes = { status: 404, code: "PGRST205", message: "Could not find the table 'public.notes' in the schema cache" };
    await page.goto("/notes");
    await expect(page.getByText("The database needs an update")).toBeVisible();
    await expect(page.getByText("017_notes.sql", { exact: true })).toBeVisible();
    expect(problems.splice(0).filter((text) => !text.includes("404"))).toEqual([]);
  });

  test("saved rows stay on screen", async ({ page, server, problems }) => {
    await open(page, "/tasks");
    await expect(page.getByText("Outline blog post")).toBeVisible();
    server.db.broken.tasks = { status: 500, code: "XX000", message: "the server is down" };
    await page.reload();
    await expect(page.getByText("Outline blog post")).toBeVisible();
    await expect(page.getByText("Showing saved data")).toBeVisible();
    expect(problems.splice(0).filter((text) => !text.includes("500"))).toEqual([]);
  });

  test("a change that isn't saved is put back", async ({ page, server, problems }) => {
    await open(page, "/tasks");
    server.db.broken.tasks = { status: 500, code: "XX000", message: "the server is down" };
    await page.getByRole("button", { name: "Finish Outline blog post" }).click();
    await expect(page.getByText("Couldn't update task")).toBeVisible();
    await expect(page.getByRole("button", { name: "Finish Outline blog post" })).toBeVisible();
    expect(problems.splice(0).filter((text) => !text.includes("500"))).toEqual([]);
  });
});

test("the weekly review moves what slipped, and takes it back", async ({ page }) => {
  await open(page, "/week");
  const choices = page.getByRole("group", { name: "What to do with Renew library books" });
  await choices.getByRole("button", { name: "Tomorrow" }).click();
  await expect(page.getByText("1 task moved to tomorrow")).toBeVisible();
  await expect(choices).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(choices).toBeVisible();
});
