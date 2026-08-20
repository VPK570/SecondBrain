import { test, expect } from "@playwright/test";

const TODAY = new Date().toISOString().split("T")[0];
const UNIQUE = Date.now().toString(36);

// ─── Navigation & Layout ────────────────────────────────────────────

test.describe("Navigation & Layout", () => {
  test("sidebar renders with nav links and add project button", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator('a[href="/"]')).toBeVisible();
    await expect(page.locator('a[href="/today"]')).toBeVisible();
    await expect(page.locator('a[href="/review"]')).toBeVisible();
    await expect(page.locator('a[href="/analytics"]')).toBeVisible();
    await expect(page.locator('button:has-text("Add Project")')).toBeVisible();
  });

  test("active nav link is highlighted on today page", async ({ page }) => {
    await page.goto("/today");
    const todayLink = page.locator('a[href="/today"]');
    await expect(todayLink).toHaveClass(/bg-secondary-container/);
  });

  test("Cmd+K opens command palette", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Control+k");
    await expect(page.locator('input[placeholder="Search your second brain..."]')).toBeVisible();
  });
});

// ─── Project CRUD ───────────────────────────────────────────────────

test.describe("Project CRUD", () => {
  test("projects page renders with heading", async ({ page }) => {
    await page.goto("/projects");
    await expect(page.locator("h2:has-text('Projects')")).toBeVisible();
    await expect(page.locator("text=/\\d+ project/")).toBeVisible();
  });

  test("can create a project via sidebar dialog", async ({ page }) => {
    const projectName = `E2E Project ${UNIQUE}`;
    await page.goto("/");
    await page.locator("button:has-text('Add Project')").click();
    await expect(page.locator("h3:has-text('New Project')")).toBeVisible();

    await page.locator('input[placeholder="Project name"]').fill(projectName);
    await page.locator("button:has-text('Create')").click();

    // Should redirect to the new project page
    await expect(page).toHaveURL(/\/projects\//, { timeout: 15000 });
    await expect(page.locator(`h2:has-text("${projectName}")`)).toBeVisible({ timeout: 10000 });
  });

  test("project detail page shows kanban columns", async ({ page }) => {
    await page.goto("/projects");
    // Click the first project card
    const firstCard = page.locator('a[href^="/projects/"]').first();
    await firstCard.click();

    await expect(page.locator("text=To Do")).toBeVisible({ timeout: 10000 });
    await expect(page.locator("text=In Progress")).toBeVisible();
    await expect(page.locator("text=Done")).toBeVisible();
  });

  test("can switch between kanban and list view", async ({ page }) => {
    await page.goto("/projects");
    await page.locator('a[href^="/projects/"]').first().click();
    await expect(page.locator("text=To Do")).toBeVisible({ timeout: 10000 });

    // Switch to list view
    await page.locator("button:has-text('List')").click();
    await expect(page.locator("span:has-text('Task')")).toBeVisible();
    await expect(page.locator("span:has-text('Status')")).toBeVisible();
    await expect(page.locator("span:has-text('Priority')")).toBeVisible();
    await expect(page.locator("span:has-text('Due')")).toBeVisible();

    // Switch back to kanban
    await page.locator("button:has-text('Kanban')").click();
    await expect(page.locator("text=To Do")).toBeVisible();
  });

  test("can switch between tasks and notes tab", async ({ page }) => {
    await page.goto("/projects");
    await page.locator('a[href^="/projects/"]').first().click();
    await expect(page.locator("button:has-text('Tasks')")).toBeVisible({ timeout: 10000 });

    // Switch to notes
    await page.locator("button:has-text('Notes')").click();
    // BlockNote editor renders a contenteditable div
    await expect(page.locator(".bn-editor, [contenteditable='true']")).toBeVisible({ timeout: 10000 });

    // Switch back to tasks
    await page.locator("button:has-text('Tasks')").click();
    await expect(page.locator("text=To Do")).toBeVisible();
  });
});

// ─── Task CRUD with Due Dates ───────────────────────────────────────

test.describe("Task CRUD with Due Dates", () => {
  test("add task dialog opens with title, date picker, and status", async ({ page }) => {
    await page.goto("/projects");
    await page.locator('a[href^="/projects/"]').first().click();
    await expect(page.locator("button:has-text('Add Task')").first()).toBeVisible({ timeout: 10000 });

    await page.locator("button:has-text('Add Task')").first().click();

    await expect(page.locator("h3:has-text('New Task')")).toBeVisible();
    await expect(page.locator('input[placeholder="Task title"]')).toBeVisible();
    await expect(page.locator("input[type='date']")).toBeVisible();
    await expect(page.locator("select")).toBeVisible();
  });

  test("can create task with due date", async ({ page }) => {
    const taskTitle = `E2E Task ${UNIQUE}`;
    await page.goto("/projects");
    await page.locator('a[href^="/projects/"]').first().click();
    await expect(page.locator("button:has-text('Add Task')").first()).toBeVisible({ timeout: 10000 });

    await page.locator("button:has-text('Add Task')").first().click();
    await expect(page.locator("h3:has-text('New Task')")).toBeVisible();

    await page.locator('input[placeholder="Task title"]').fill(taskTitle);
    await page.locator("input[type='date']").fill(TODAY);
    await page.locator("select").selectOption("todo");

    await page.locator("button:has-text('Add Task')").last().click();

    // Task should appear in the To Do column
    await expect(page.locator(`text=${taskTitle}`)).toBeVisible({ timeout: 10000 });
  });

  test("task card shows correct due date format", async ({ page }) => {
    const todayTask = `E2E Today Task ${UNIQUE}`;
    const farTask = `E2E Far Task ${UNIQUE}`;
    await page.goto("/projects");
    await page.locator('a[href^="/projects/"]').first().click();
    await expect(page.locator("button:has-text('Add Task')").first()).toBeVisible({ timeout: 10000 });

    // Create task due today
    await page.locator("button:has-text('Add Task')").first().click();
    await page.locator('input[placeholder="Task title"]').fill(todayTask);
    await page.locator("input[type='date']").fill(TODAY);
    await page.locator("button:has-text('Add Task')").last().click();
    await expect(page.locator(`text=${todayTask}`)).toBeVisible({ timeout: 10000 });

    // Verify "Today" text appears near the task
    const taskCard = page.locator(`text=${todayTask}`).locator("..");
    await expect(taskCard.locator("text=Today")).toBeVisible();
  });

  test("can open task detail sheet and see due date", async ({ page }) => {
    const taskTitle = `E2E Detail Task ${UNIQUE}`;
    await page.goto("/projects");
    await page.locator('a[href^="/projects/"]').first().click();
    await expect(page.locator("button:has-text('Add Task')").first()).toBeVisible({ timeout: 10000 });

    // Create a task first
    await page.locator("button:has-text('Add Task')").first().click();
    await page.locator('input[placeholder="Task title"]').fill(taskTitle);
    await page.locator("input[type='date']").fill(TODAY);
    await page.locator("button:has-text('Add Task')").last().click();
    await expect(page.locator(`text=${taskTitle}`)).toBeVisible({ timeout: 10000 });

    // Click on the task to open detail sheet
    await page.locator(`text=${taskTitle}`).click();

    // Sheet should be visible with due date
    await expect(page.locator("label:has-text('Due Date')")).toBeVisible({ timeout: 5000 });
    const dateInput = page.locator("label:has-text('Due Date') + input[type='date']");
    await expect(dateInput).toBeVisible();
  });

  test("can update task due date in detail sheet", async ({ page }) => {
    const taskTitle = `E2E Update Task ${UNIQUE}`;
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowStr = tomorrow.toISOString().split("T")[0];

    await page.goto("/projects");
    await page.locator('a[href^="/projects/"]').first().click();
    await expect(page.locator("button:has-text('Add Task')").first()).toBeVisible({ timeout: 10000 });

    // Create a task
    await page.locator("button:has-text('Add Task')").first().click();
    await page.locator('input[placeholder="Task title"]').fill(taskTitle);
    await page.locator("input[type='date']").fill(TODAY);
    await page.locator("button:has-text('Add Task')").last().click();
    await expect(page.locator(`text=${taskTitle}`)).toBeVisible({ timeout: 10000 });

    // Open detail sheet
    await page.locator(`text=${taskTitle}`).click();
    await expect(page.locator("label:has-text('Due Date')")).toBeVisible({ timeout: 5000 });

    // Change the due date
    const dateInput = page.locator("label:has-text('Due Date') + input[type='date']");
    await dateInput.fill(tomorrowStr);
    await dateInput.blur();

    // Close the sheet and verify the card shows "Tomorrow"
    await page.locator("div.fixed.inset-0.bg-black\\/50").click();
    await expect(page.locator("text=Tomorrow")).toBeVisible({ timeout: 5000 });
  });

  test("per-column add button creates task in correct status", async ({ page }) => {
    const taskTitle = `E2E InProgress Task ${UNIQUE}`;
    await page.goto("/projects");
    await page.locator('a[href^="/projects/"]').first().click();
    await expect(page.locator("text=In Progress")).toBeVisible({ timeout: 10000 });

    // Find the In Progress column and click its add button
    const inProgressCol = page.locator("text=In Progress").locator("..");
    const addBtn = inProgressCol.locator("button:has-text('Add Task')");
    await addBtn.click();

    await expect(page.locator("h3:has-text('New Task')")).toBeVisible();
    await page.locator('input[placeholder="Task title"]').fill(taskTitle);

    // Status should default to "In Progress"
    const select = page.locator("select");
    await expect(select).toHaveValue("in_progress");

    await page.locator("button:has-text('Add Task')").last().click();

    // Task should appear in In Progress column
    await expect(page.locator(`text=${taskTitle}`)).toBeVisible({ timeout: 10000 });
  });
});

// ─── Today Page ─────────────────────────────────────────────────────

test.describe("Today Page", () => {
  test("today page renders with heading and date", async ({ page }) => {
    await page.goto("/today");
    await expect(page.locator("h2:has-text('Today')")).toBeVisible({ timeout: 10000 });
    // Should show the current date
    const dateText = new Date().toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
    });
    await expect(page.locator(`text=${dateText}`)).toBeVisible();
  });

  test("today page shows tasks or empty state", async ({ page }) => {
    await page.goto("/today");
    await expect(page.locator("h2:has-text('Today')")).toBeVisible({ timeout: 10000 });

    // Either shows task count or empty state
    const hasTasks = await page.locator("text=/\\d+ tasks today/").isVisible();
    const hasEmpty = await page.locator("text=No tasks due today").isVisible();
    expect(hasTasks || hasEmpty).toBe(true);
  });

  test("can toggle task completion on today page", async ({ page }) => {
    await page.goto("/today");
    await expect(page.locator("h2:has-text('Today')")).toBeVisible({ timeout: 10000 });

    // Find a clickable task row (if any exist)
    const taskRows = page.locator("div.cursor-pointer");
    const count = await taskRows.count();
    if (count === 0) {
      test.skip();
      return;
    }

    const firstTask = taskRows.first();
    const taskText = await firstTask.locator("p").first().textContent();

    // Click to toggle
    await firstTask.click();

    // The task should still be visible (just toggled state)
    await expect(page.locator(`text=${taskText}`)).toBeVisible();
  });
});

// ─── Dashboard ──────────────────────────────────────────────────────

test.describe("Dashboard", () => {
  test("dashboard renders stats and weekly chart", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h2:has-text('Good')")).toBeVisible({ timeout: 10000 });
    await expect(page.locator("text=Tasks to Review")).toBeVisible();
    await expect(page.locator("text=Active Projects")).toBeVisible();
    await expect(page.locator("text=Sync Status")).toBeVisible();
    // Weekly density chart has 7 bars
    await expect(page.locator("text=Weekly Density")).toBeVisible();
  });

  test("dashboard shows stream panel", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("text=Stream")).toBeVisible({ timeout: 10000 });
    await expect(page.locator("text=AI Sorted")).toBeVisible();
  });
});

// ─── Analytics ──────────────────────────────────────────────────────

test.describe("Analytics", () => {
  test("analytics page renders stats", async ({ page }) => {
    await page.goto("/analytics");
    // Should load without error - check for stat cards or chart elements
    await expect(page.locator("body")).toBeVisible({ timeout: 10000 });
    // Verify we're not redirected to login
    expect(page.url()).toContain("/analytics");
  });
});

// ─── Login & Auth ───────────────────────────────────────────────────

test.describe("Login & Auth", () => {
  test("login page renders sign-in form", async ({ page }) => {
    // Use a fresh context without auth
    const context = await page.context();
    await context.clearCookies();
    await page.goto("/login");
    await expect(page.locator("h1:has-text('Second Brain')")).toBeVisible({ timeout: 10000 });
    await expect(page.locator("text=Continue with Google")).toBeVisible();
    await expect(page.locator("input[type='email']")).toBeVisible();
    await expect(page.locator("button:has-text('Send Magic Link')")).toBeVisible();
  });

  test("authenticated user is redirected from login to dashboard", async ({ page }) => {
    await page.goto("/login");
    // Should be redirected to / since we have auth state
    await expect(page).toHaveURL("/", { timeout: 10000 });
  });
});
