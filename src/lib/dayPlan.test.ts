import { describe, expect, it } from "vitest";
import { dueDayKey } from "@/lib/dates";
import type { Task } from "@/lib/queries";
import { isAllDayValue } from "@/lib/recurrence";
import { dropPatch, laterChoices, leftovers, moveToDay, pickChanges, planCandidates, wrapChanges } from "./dayPlan";
import { buildDay } from "./timeline";

const at = (hour: number, minute = 0, day = 10) => new Date(2026, 5, day, hour, minute);
const iso = (hour: number, minute = 0, day = 10) => at(hour, minute, day).toISOString();
const NOW = at(16, 22);
const TODAY = "2026-06-10";
const TOMORROW = "2026-06-11";

const task = (over: Partial<Task> = {}): Task => ({
  id: over.title ?? "t",
  title: "t",
  status: "todo",
  due_date: null,
  project_id: null,
  ...over,
});

describe("moveToDay", () => {
  it("moves a deadline that has come, and leaves one further away", () => {
    expect(moveToDay(task({ due_date: "2026-06-08" }), TODAY, NOW)).toEqual({ due_date: TODAY, scheduled_for: TODAY });
    expect(moveToDay(task({ due_date: "2026-06-12" }), TOMORROW, NOW)).toEqual({ scheduled_for: TOMORROW });
    expect(moveToDay(task(), TOMORROW, NOW)).toEqual({ scheduled_for: TOMORROW });
  });

  it("keeps the time of day while it is still ahead", () => {
    expect(moveToDay(task({ due_date: iso(18, 30, 9) }), TODAY, NOW).due_date).toBe(iso(18, 30));
    expect(moveToDay(task({ due_date: iso(9, 0, 9) }), TODAY, NOW).due_date).toBe(TODAY);
    expect(moveToDay(task({ due_date: iso(9) }), TOMORROW, NOW).due_date).toBe(iso(9, 0, 11));
  });

  it("frees a task whose time went by today", () => {
    expect(moveToDay(task({ due_date: iso(15), scheduled_for: TODAY }), TODAY, NOW)).toEqual({ due_date: TODAY });
  });

  it("changes nothing when it is already right", () => {
    expect(moveToDay(task({ due_date: iso(19), scheduled_for: TODAY }), TODAY, NOW)).toEqual({});
  });
});

describe("dropPatch", () => {
  it("clears today's dates but not a deadline that is still ahead", () => {
    expect(dropPatch(task({ due_date: TODAY, scheduled_for: TODAY }), NOW)).toEqual({ due_date: null, scheduled_for: null });
    expect(dropPatch(task({ due_date: "2026-06-12", scheduled_for: TODAY }), NOW)).toEqual({ scheduled_for: null });
  });
});

describe("laterChoices", () => {
  const labels = (t: Task, now: Date) => laterChoices(t, now).map((c) => c.label);

  it("moves a timed task to a new time", () => {
    const [hour, evening, tomorrow, anytime] = laterChoices(task({ due_date: iso(16) }), NOW);
    expect(hour).toMatchObject({ label: "In an hour", patch: { due_date: iso(17, 30) } });
    expect(evening).toMatchObject({ label: "This evening", at: at(20) });
    expect(new Date(evening.patch!.due_date!).getHours()).toBe(20);
    expect(tomorrow).toMatchObject({ label: "Tomorrow, same time", patch: { due_date: iso(16, 0, 11) } });
    expect(anytime).toMatchObject({ label: "Any time today", patch: { due_date: TODAY } });
  });

  it("hides an untimed task instead, so its deadline stays", () => {
    const choices = laterChoices(task({ due_date: "2026-06-12", scheduled_for: TODAY }), NOW);
    expect(choices.map((c) => c.label)).toEqual(["In an hour", "This evening", "Tomorrow"]);
    expect(choices[0]).toMatchObject({ until: iso(17, 30) });
    expect(choices[0].patch).toBeUndefined();
    expect(choices[2].patch).toEqual({ scheduled_for: TOMORROW });
  });

  it("offers no times that are gone or on the next day", () => {
    expect(labels(task(), at(19, 30))).toEqual(["In an hour", "Tomorrow"]);
    expect(labels(task(), at(23, 10))).toEqual(["Tomorrow"]);
  });

  it("never picks a time that is stored as all day", () => {
    // Some hour of the day is midnight UTC, wherever this runs.
    for (let hour = 0; hour < 23; hour++) {
      for (const minute of [0, 15, 30, 45]) {
        const choice = laterChoices(task({ due_date: iso(0, 5) }), at(hour, minute)).find((c) => c.label === "In an hour");
        if (choice) expect(isAllDayValue(choice.patch!.due_date!), `${hour}:${minute}`).toBe(false);
      }
    }
  });
});

describe("morning plan", () => {
  const MORNING = at(8);
  const tasks = [
    task({ title: "late", due_date: "2026-06-08" }),
    task({ title: "due", due_date: TODAY }),
    task({ title: "timed", due_date: iso(17) }),
    task({ title: "picked", scheduled_for: TODAY }),
    task({ title: "friday", due_date: "2026-06-12" }),
    task({ title: "started", status: "in_progress" }),
    task({ title: "important", priority: "high" }),
    task({ title: "someday" }),
    task({ title: "planned for later", priority: "high", scheduled_for: "2026-06-20" }),
    task({ title: "finished", status: "done", priority: "high" }),
  ];
  const day = buildDay({ now: MORNING, tasks });
  const candidates = planCandidates(tasks, day, MORNING);

  it("offers overdue, due and suggested tasks, with earlier picks first", () => {
    expect(candidates.map((c) => [c.task.title, c.why])).toEqual([
      ["picked", "today"],
      ["late", "overdue"],
      ["due", "today"],
      ["friday", "soon"],
      ["started", "started"],
      ["important", "important"],
    ]);
  });

  it("plans the picks for today and lets go of the others", () => {
    const changes = pickChanges(candidates, ["late", "friday"], MORNING);
    expect(changes.map((c) => [c.task.title, c.patch])).toEqual([
      ["picked", { scheduled_for: null }],
      ["late", { due_date: TODAY, scheduled_for: TODAY }],
      ["friday", { scheduled_for: TODAY }],
    ]);
  });

  it("keeps the list short", () => {
    const many = Array.from({ length: 30 }, (_, i) => task({ title: `late ${i}`, due_date: "2026-06-01" }));
    expect(planCandidates(many, buildDay({ now: MORNING, tasks: many }), MORNING)).toHaveLength(10);
  });
});

describe("evening wrap-up", () => {
  it("moves what is left to tomorrow, drops the rest, and leaves tonight's plans alone", () => {
    const EVENING = at(20);
    const tasks = [
      task({ title: "late", due_date: "2026-06-08" }),
      task({ title: "missed", due_date: iso(15) }),
      task({ title: "today", due_date: TODAY }),
      task({ title: "tonight", due_date: iso(21) }),
    ];
    const left = leftovers(buildDay({ now: EVENING, tasks }));
    expect(left.map((item) => item.title)).toEqual(["today", "late", "missed"]);
    const changes = wrapChanges(left, ["late"], EVENING);
    expect(changes.find((c) => c.task.title === "late")?.patch).toEqual({ due_date: null });
    changes
      .filter((c) => c.task.title !== "late")
      .forEach((c) => {
        expect(dueDayKey(c.patch.due_date!)).toBe(TOMORROW);
        expect(c.patch.scheduled_for).toBe(TOMORROW);
      });
    expect(changes).toHaveLength(3);
  });
});
