import { describe, expect, it, vi } from "vitest";
import { projectCards, cardText } from "./projectList";
import type { Project, Task } from "./queries";
import { firstRows, groupTasks, listDay, rowText, type TaskFilter } from "./taskList";

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

// Wednesday 30 December 2026, 4:22 pm.
const now = new Date(2026, 11, 30, 16, 22);
const allDay = (day: string) => `${day}T00:00:00+00:00`;
const at = (day: number, hour: number) => new Date(2026, 11, day, hour).toISOString();
const task = (title: string, fields: Partial<Task> = {}) =>
  ({ id: title, title, status: "todo", priority: "low", due_date: null, project_id: null, ...fields }) as Task;
const OPEN: TaskFilter = { show: "open", priority: null };
const college = { project_id: "c", projects: { id: "c", title: "college" } };

const tasks = [
  task("undated"),
  task("late", { due_date: allDay("2026-12-28"), ...college }),
  task("slipped plan", { scheduled_for: "2026-12-27", due_date: allDay("2027-01-05") }),
  task("evening", { due_date: at(30, 19) }),
  task("afternoon", { due_date: at(30, 17) }),
  task("today, high", { due_date: allDay("2026-12-30"), priority: "high" }),
  task("tomorrow", { scheduled_for: "2026-12-31", due_date: allDay("2027-01-04"), status: "in_progress", ...college }),
  task("this week", { due_date: allDay("2027-01-06") }),
  task("later", { due_date: allDay("2027-01-07") }),
  task("done today", { status: "done", completed_at: at(30, 9), ...college }),
  task("done long ago", { status: "done", completed_at: null }),
];
const names = (groups: { title: string; tasks: Task[] }[]) => groups.map((g) => [g.title, g.tasks.map((t) => t.title)]);

describe("groupTasks", () => {
  it("sorts open tasks into days", () => {
    expect(names(groupTasks(tasks, "date", OPEN, now))).toEqual([
      ["Overdue", ["late"]],
      ["Today", ["afternoon", "evening", "today, high", "slipped plan"]],
      ["Tomorrow", ["tomorrow"]],
      ["Next 7 days", ["this week"]],
      ["Later", ["later"]],
      ["No date", ["undated"]],
    ]);
  });

  it("filters by state and priority", () => {
    expect(names(groupTasks(tasks, "date", { show: "doing", priority: null }, now))).toEqual([["Tomorrow", ["tomorrow"]]]);
    expect(names(groupTasks(tasks, "date", { show: "open", priority: "high" }, now))).toEqual([["Today", ["today, high"]]]);
    expect(names(groupTasks(tasks, "date", { show: "done", priority: null }, now))).toEqual([
      ["Finished today", ["done today"]],
      ["Earlier", ["done long ago"]],
    ]);
  });

  it("groups by project, with finished ones last and tasks without a project at the end", () => {
    const groups = groupTasks(tasks, "project", { show: "all", priority: null }, now);
    expect(groups.map((g) => [g.title, g.projectId])).toEqual([["college", "c"], ["No project", undefined]]);
    expect(groups[0].tasks.map((t) => t.title)).toEqual(["late", "tomorrow", "done today"]);
    expect(groups.reduce((n, g) => n + g.tasks.length, 0)).toBe(tasks.length);
  });

  it("lists a task on its planned day or its deadline, whichever is first", () => {
    expect(listDay({ scheduled_for: "2027-01-08", due_date: allDay("2027-01-02") }, "2026-12-30")).toBe("2027-01-02");
    expect(listDay({ scheduled_for: "2026-12-20", due_date: null }, "2026-12-30")).toBe("2026-12-20");
  });

  it("cuts long lists off across groups", () => {
    const groups = groupTasks(tasks, "date", OPEN, now);
    expect(names(firstRows(groups, 3))).toEqual([["Overdue", ["late"]], ["Today", ["afternoon", "evening"]]]);
    expect(firstRows(groups, 100)).toEqual(groups);
  });

  it("handles 1,000 tasks quickly", () => {
    const many = Array.from({ length: 1000 }, (_, i) => task(`t${i}`, { due_date: allDay(`2027-01-${String((i % 28) + 1).padStart(2, "0")}`) }));
    const start = performance.now();
    groupTasks(many, "date", OPEN, now);
    expect(performance.now() - start).toBeLessThan(200);
  });
});

describe("rowText", () => {
  const text = (title: string, by: "date" | "project" | "board" = "date") => rowText(tasks.find((t) => t.title === title)!, by, now);

  it("says the day only when the title above doesn't", () => {
    expect(text("late")).toEqual({ sub: "Mon 28 Dec, college", at: "" });
    expect(text("afternoon")).toEqual({ sub: "", at: "5:00 pm" });
    expect(text("afternoon", "project")).toEqual({ sub: "Today", at: "5:00 pm" });
    expect(text("tomorrow")).toEqual({ sub: "Due Mon 4 Jan 2027, college, doing", at: "" });
    expect(text("today, high")).toEqual({ sub: "High priority", at: "Due today" });
  });

  it("says when a finished task was done", () => {
    expect(text("done today")).toEqual({ sub: "college", at: "9:00 am" });
    expect(text("done long ago")).toEqual({ sub: "", at: "" });
  });

  it("mentions steps, repeats and a snooze that isn't over", () => {
    const busy = task("busy", {
      checklist: [{ id: "1", text: "a", done: true }, { id: "2", text: "b", done: false }],
      recurrence_rule: "daily",
      snoozed_until: at(31, 9),
    });
    expect(rowText(busy, "date", now).sub).toBe("1 of 2 steps, repeats, snoozed until tomorrow, 9:00 am");
  });
});

it("sums up projects, with the ones in use first", () => {
  const projects = [
    { id: "a", title: "Attic", status: "archived" },
    { id: "c", title: "college", status: "active" },
    { id: "b", title: "Blog", status: "active" },
  ] as Project[];
  const cards = projectCards(projects, tasks, now);
  expect(cards.map((c) => c.project.title)).toEqual(["Blog", "college", "Attic"]);
  expect(cards[1]).toMatchObject({ done: 1, total: 3, due: "2026-12-28", next: { title: "late" } });
  expect(cards.slice(0, 2).map((c) => cardText(c, now))).toEqual(["No tasks yet", "2 left, first deadline Mon 28 Dec"]);
});
