import { describe, expect, it, vi } from "vitest";
import type { FocusSession } from "@/lib/focus";
import type { Habit, HabitLog } from "@/lib/habitQueries";
import type { Task } from "@/lib/queries";
import type { LoadError } from "@/lib/rows";
import type { PhoneAction } from "./types";

vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));

import { afterStep, stepsFor, withPresses, type PressList, type PressLists, type PressStep } from "./presses";

const MINUTE = 60_000;
const now = new Date(2026, 11, 28, 18, 0);
const ago = (minutes: number) => now.getTime() - minutes * MINUTE;
const iso = (at: number) => new Date(at).toISOString();

const task = (id: string, more: Partial<Task> = {}): Task => ({
  id,
  title: `Task ${id}`,
  status: "todo",
  due_date: iso(ago(5)),
  project_id: null,
  ...more,
});
const session = (id: string, task_id: string, from: number, to: number | null = null): FocusSession => ({
  id,
  task_id,
  title: id,
  started_at: iso(from),
  ended_at: to === null ? null : iso(to),
});
const gym: Habit = { id: "gym", name: "Gym", icon: "", frequency: "daily", target_count: 1, created_at: "" };
const log = (logged_date: string, count: number): HabitLog => ({
  id: `log-${logged_date}`,
  habit_id: "gym",
  user_id: "u",
  logged_date,
  count,
  notes: null,
});

const ready = <T>(rows: T[]): PressList<T> => ({ rows, status: "ready", error: null });
const loading: PressList<never> = { rows: [], status: "loading", error: null };
const failed = (kind: LoadError["kind"]): PressList<never> => ({ rows: [], status: "error", error: { kind, message: "" } });
const have = (lists: Partial<PressLists> = {}): PressLists => ({
  tasks: ready([task("a"), task("b"), task("old", { status: "done" })]),
  habits: ready([gym]),
  logs: ready<HabitLog>([]),
  sessions: ready<FocusSession>([]),
  ...lists,
});
const press = (action: PhoneAction["action"], id: string, minutesAgo = 0, kind: PhoneAction["kind"] = "task"): PhoneAction => ({
  action,
  id,
  kind,
  at: ago(minutesAgo),
});
const steps = (p: PhoneAction, lists: PressLists) => {
  const found = stepsFor(p, lists, now);
  if (found === "wait") throw new Error("expected steps");
  return found;
};
const names = (list: PressStep[]) => list.map((s) => s.do);

describe("stepsFor a task", () => {
  it("finishes it at the time of the press", () => {
    expect(steps(press("done", "a", 90), have())).toMatchObject([{ do: "finish", task: { id: "a" }, at: new Date(ago(90)) }]);
  });

  it("ignores a task that is done or gone", () => {
    (["done", "snooze", "start", "stop"] as const).forEach((action) => {
      expect(steps(press(action, "old"), have())).toEqual([]);
      expect(steps(press(action, "deleted"), have())).toEqual([]);
    });
  });

  it("also stops its timer, but nobody else's", () => {
    const timed = have({ sessions: ready([session("s", "a", ago(30))]) });
    const found = steps(press("done", "a", 10), timed);
    expect(names(found)).toEqual(["stop", "finish"]);
    expect(found[0]).toMatchObject({ session: { id: "s" }, at: new Date(ago(10)) });
    expect(names(steps(press("done", "b", 10), timed))).toEqual(["finish"]);
  });

  it("snoozes for ten minutes from the press, unless those are over", () => {
    expect(steps(press("snooze", "a", 4), have())).toMatchObject([{ do: "snooze", until: new Date(ago(4) + 10 * MINUTE) }]);
    expect(steps(press("snooze", "a", 11), have())).toEqual([]);
  });

  it("starts the timer when Start was pressed, and ends the one that ran until then", () => {
    const found = steps(press("start", "b", 20), have({ sessions: ready([session("s", "a", ago(60))]) }));
    expect(found).toMatchObject([
      { do: "stop", session: { id: "s" }, at: new Date(ago(20)) },
      { do: "start", task: { id: "b" }, at: new Date(ago(20)) },
    ]);
  });

  it("doesn't start twice, or over something that was started later", () => {
    expect(steps(press("start", "a", 5), have({ sessions: ready([session("s", "a", ago(5))]) }))).toEqual([]);
    expect(steps(press("start", "a", 20), have({ sessions: ready([session("s", "b", ago(10), ago(2))]) }))).toEqual([]);
  });

  it("starts again when the last timer of the task was forgotten", () => {
    const found = steps(press("start", "a", 1), have({ sessions: ready([session("s", "a", ago(20 * 60))]) }));
    expect(names(found)).toEqual(["stop", "start"]);
    expect(found[0]).toMatchObject({ at: new Date(ago(16 * 60)) });
  });

  it("stops only the timer of its own task, and never before it started", () => {
    const timed = have({ sessions: ready([session("s", "a", ago(30))]) });
    expect(steps(press("stop", "a", 10), timed)).toMatchObject([{ do: "stop", at: new Date(ago(10)) }]);
    expect(steps(press("stop", "b", 10), timed)).toEqual([]);
    expect(steps(press("stop", "a", 40), timed)).toMatchObject([{ at: new Date(ago(30)) }]);
  });

  it("corrects a timer that was cut off as forgotten", () => {
    const cut = have({ sessions: ready([session("s", "a", ago(600), ago(360))]) });
    expect(steps(press("stop", "a", 570), cut)).toMatchObject([{ do: "stop", at: new Date(ago(570)) }]);
    expect(steps(press("stop", "a", 300), cut)).toEqual([]);
  });
});

describe("stepsFor a habit or an event", () => {
  it("ticks off the habit on the day of the press", () => {
    expect(steps(press("done", "gym", 0, "habit"), have())).toMatchObject([{ do: "habit", day: "2026-12-28" }]);
    expect(steps(press("done", "gym", 20 * 60, "habit"), have())).toMatchObject([{ do: "habit", day: "2026-12-27" }]);
  });

  it("never unticks one that is done", () => {
    const ticked = have({ logs: ready([log("2026-12-28", 1)]) });
    expect(steps(press("done", "gym", 0, "habit"), ticked)).toEqual([]);
    const half = have({ habits: ready([{ ...gym, target_count: 3 }]), logs: ready([log("2026-12-28", 1)]) });
    expect(steps(press("done", "gym", 0, "habit"), half)).toMatchObject([{ existing: { count: 1 } }]);
  });

  it("leaves snoozed habits, several habits at once and events to the phone", () => {
    expect(steps(press("snooze", "gym", 0, "habit"), have())).toEqual([]);
    expect(steps(press("done", "habits", 0, "habit"), have())).toEqual([]);
    expect(steps(press("snooze", "e1", 0, "event"), have())).toEqual([]);
  });
});

describe("lists that aren't there", () => {
  it("waits while something is loading or offline", () => {
    [loading, failed("offline"), failed("signed-out")].forEach((tasks) =>
      expect(stepsFor(press("done", "a"), have({ tasks }), now)).toBe("wait")
    );
    expect(stepsFor(press("done", "a"), have({ sessions: loading }), now)).toBe("wait");
    expect(stepsFor(press("start", "a"), have({ sessions: failed("offline") }), now)).toBe("wait");
    expect(stepsFor(press("done", "gym", 0, "habit"), have({ logs: loading }), now)).toBe("wait");
  });

  it("doesn't wait for a table that doesn't exist yet", () => {
    const sessions = failed("needs-migration");
    expect(names(steps(press("done", "a"), have({ sessions })))).toEqual(["finish"]);
    expect(steps(press("start", "a"), have({ sessions }))).toEqual([]);
  });

  it("finishes a task even if the timers failed to load", () => {
    expect(names(steps(press("done", "a"), have({ sessions: failed("unknown") })))).toEqual(["finish"]);
  });
});

describe("withPresses", () => {
  it("plays presses in order, each on top of the one before", () => {
    const after = withPresses(have(), [press("start", "a", 40), press("start", "b", 20), press("done", "b", 5)], now);
    expect(after.sessions.rows.map((s) => [s.task_id, s.started_at, s.ended_at])).toEqual([
      ["b", iso(ago(20)), iso(ago(5))],
      ["a", iso(ago(40)), iso(ago(20))],
    ]);
    expect(after.tasks.rows.map((t) => t.status)).toEqual(["todo", "done", "done"]);
  });

  it("does nothing the second time", () => {
    const presses = [press("done", "a", 5), press("done", "gym", 5, "habit"), press("start", "b", 4), press("stop", "b", 1)];
    const once = withPresses(have(), presses, now);
    presses.forEach((p) => expect(steps(p, once)).toEqual([]));
  });

  it("skips what has to wait and keeps the lists as they were", () => {
    const lists = have({ logs: loading });
    expect(withPresses(lists, [press("done", "gym", 0, "habit")], now)).toEqual(lists);
  });

  it("uses the timer the database made", () => {
    const [start] = steps(press("start", "a", 3), have());
    const after = afterStep(have(), start, session("real", "a", ago(0)));
    expect(after.sessions.rows[0]).toMatchObject({ id: "real", started_at: iso(ago(3)) });
  });
});
