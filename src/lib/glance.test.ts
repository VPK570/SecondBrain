import { describe, expect, it } from "vitest";
import type { Habit } from "@/lib/habitQueries";
import type { Task } from "@/lib/queries";
import type { CalendarEvent } from "@/lib/schedule";
import { comingUp, dayLine, dayTags, focusPlan, habitsToday, shortDay, sky } from "./glance";
import { buildDay, type DayInput } from "./timeline";

// Wednesday 10 June 2026. All times are local, so the tests pass in every time zone.
const at = (hour: number, minute = 0, day = 10) => new Date(2026, 5, day, hour, minute);
const iso = (hour: number, minute = 0, day = 10) => at(hour, minute, day).toISOString();
const NOW = at(16, 0);
const midnightUtc = (day: string) => `${day}T00:00:00+00:00`;

const task = (id: string, over: Partial<Task> = {}): Task => ({ id, title: id, status: "todo", due_date: null, project_id: null, ...over });
const event = (id: string, start: string, end: string, over: Partial<CalendarEvent> & { repeats?: boolean } = {}) => ({
  id,
  calendarId: "primary",
  title: id,
  start,
  end,
  allDay: false,
  htmlLink: null,
  location: null,
  ...over,
});
const habit = (id: string, over: Partial<Habit> = {}): Habit => ({ id, name: id, icon: "", frequency: "daily", target_count: 1, created_at: "", ...over });
const line = (over: Partial<DayInput> = {}, now = NOW) => dayLine(buildDay({ now, tasks: [], ...over }), now);
const box = (made: ReturnType<typeof line>, title: string) => made.boxes.find((b) => b.item.title === title)!;

describe("dayLine", () => {
  it("runs from 7 am to 11 pm, with now in its place", () => {
    const { now, hours } = line();
    expect(now).toBeCloseTo(9 / 16);
    expect(hours.map((hour) => hour.label)).toEqual(["8 am", "10 am", "12 pm", "2 pm", "4 pm", "6 pm", "8 pm", "10 pm"]);
    expect(hours[0].left).toBeCloseTo(1 / 16);
  });

  it("grows for something early or late, and never leaves the day", () => {
    const early = line({ events: [event("run", iso(5, 30), iso(6))] });
    expect(box(early, "run").left).toBeCloseTo(0.5 / 18);
    const night = line({ events: [event("train", iso(23, 30), iso(6, 0, 11))] });
    expect(box(night, "train").left + box(night, "train").width).toBeCloseTo(1);
    expect(line({}, at(0, 10)).now).toBeCloseTo(10 / 60 / 23);
    expect(line({}, at(23, 59)).now).toBeLessThan(1);
  });

  it("says what is over, late, on now and still ahead", () => {
    const made = line({
      events: [event("lecture", iso(9), iso(10)), event("call", iso(15, 30), iso(16, 30))],
      tasks: [
        task("bank", { due_date: iso(17), estimated_minutes: 60 }),
        task("missed", { due_date: iso(12), estimated_minutes: 60 }),
        task("someday"),
      ],
    });
    expect(made.boxes.map((b) => [b.item.title, b.state])).toEqual([
      ["lecture", "over"],
      ["missed", "late"],
      ["call", "now"],
      ["bank", "ahead"],
    ]);
    expect(box(made, "bank")).toMatchObject({ level: 0 });
    expect(box(made, "bank").left).toBeCloseTo(10 / 16);
    expect(box(made, "bank").width).toBeCloseTo(1 / 16);
  });

  it("stacks boxes that overlap, and gives short ones some width", () => {
    const made = line({
      events: [
        event("lab", iso(18), iso(20)),
        event("call", iso(19), iso(19, 5)),
        event("dinner", iso(20), iso(21)),
      ],
    });
    expect(made.boxes.map((b) => [b.item.title, b.level])).toEqual([["lab", 0], ["call", 1], ["dinner", 0]]);
    expect(box(made, "call").width).toBeGreaterThan(0.01);
  });
});

describe("dayTags", () => {
  const events = [event("Project call", iso(17), iso(17, 30)), event("Gym", iso(17, 30), iso(18)), event("Film", iso(22, 30), iso(23))];

  it("names what is ahead and uses a new row when names would touch", () => {
    const tags = dayTags(line({ events: events.concat(event("Lecture", iso(9), iso(10))) }).boxes, 1000);
    expect(tags.map((tag) => [tag.box.item.title, tag.row, tag.flip])).toEqual([
      ["Project call", 0, false],
      ["Gym", 1, false],
      ["Film", 0, true],
    ]);
  });

  it("needs one row when there is room", () => {
    expect(dayTags(line({ events }).boxes, 6000).map((tag) => tag.row)).toEqual([0, 0, 0]);
  });

  it("leaves out names that don't fit any more", () => {
    const many = Array.from({ length: 9 }, (_, i) => event(`Meeting number ${i}`, iso(17, i * 5), iso(17, i * 5 + 5)));
    expect(dayTags(line({ events: many }).boxes, 1000).map((tag) => tag.row)).toEqual([0, 1, 2, 3]);
  });
});

describe("sky", () => {
  it("has the sun up from six to seven, highest in between", () => {
    expect(sky(at(6)).night).toBe(false);
    expect(sky(at(6)).height).toBeCloseTo(0);
    expect(sky(at(12, 30)).height).toBeCloseTo(1);
    expect(sky(at(18, 59)).night).toBe(false);
  });

  it("has the moon for the rest", () => {
    expect(sky(at(19))).toMatchObject({ night: true });
    expect(sky(at(0, 30))).toEqual({ night: true, height: 1 });
    expect(sky(at(5, 59)).night).toBe(true);
  });
});

describe("shortDay", () => {
  it("uses the fewest words that are still clear", () => {
    const days = ["2026-06-10", "2026-06-11", "2026-06-12", "2026-06-16", "2026-06-17", "2026-06-08"];
    expect(days.map((day) => shortDay(day, NOW))).toEqual(["Today", "Tomorrow", "Fri", "Tue", "17 Jun", "Mon"]);
  });
});

describe("comingUp", () => {
  const list = (over: Partial<DayInput>) => comingUp({ now: NOW, tasks: [], ...over }).map((item) => [item.title, item.at]);

  it("puts tasks, deadlines, exams and events in one order", () => {
    expect(
      list({
        tasks: [task("Pay the bill", { due_date: midnightUtc("2026-06-12") }), task("Pack", { scheduled_for: "2026-06-11", due_date: midnightUtc("2026-06-20") })],
        assignments: [{ id: "a", subject_id: "s", title: "ER diagram", due_date: "2026-06-13", status: "todo" } as never],
        subjects: [{ id: "s", name: "Databases", exam_date: "2026-06-22" } as never],
        events: [event("Dentist", iso(11, 0, 11), iso(12, 0, 11)), event("Break", "2026-06-09", "2026-06-12", { allDay: true })],
      })
    ).toEqual([
      ["Break", "All day"],
      ["Dentist", "Tomorrow"],
      ["Pack", "Tomorrow"],
      ["Pay the bill", "Fri"],
      ["ER diagram", "Sat"],
      ["Databases exam", "22 Jun"],
    ]);
  });

  it("leaves out what is already on the page, done, repeating or far away", () => {
    expect(
      list({
        tasks: [
          task("today", { due_date: midnightUtc("2026-06-10") }),
          task("late", { due_date: midnightUtc("2026-06-08") }),
          task("picked for today", { scheduled_for: "2026-06-10", due_date: midnightUtc("2026-06-12") }),
          task("done", { status: "done", due_date: midnightUtc("2026-06-12") }),
          task("far", { due_date: midnightUtc("2026-07-12") }),
          task("no day"),
        ],
        assignments: [{ id: "a", subject_id: "s", title: "due now", due_date: "2026-06-10", status: "todo" } as never],
        events: [
          event("class", iso(9, 0, 11), iso(10, 0, 11), { repeats: true }),
          event("earlier today", iso(9), iso(10)),
          event("[SB] mirror", iso(9, 0, 11), iso(10, 0, 11)),
        ],
      })
    ).toEqual([]);
  });

  it("uses the day a task was put off to", () => {
    expect(list({ tasks: [task("later", { due_date: midnightUtc("2026-06-08"), snoozed_until: iso(9, 0, 12) })] })).toEqual([["later", "Fri"]]);
  });
});

describe("habitsToday", () => {
  it("keeps the order when one is ticked", () => {
    const habits = [habit("read"), habit("stretch"), habit("water")];
    const logs = [{ id: "l", habit_id: "read", user_id: "u", logged_date: "2026-06-10", count: 1, notes: null }];
    const items = habitsToday(buildDay({ now: NOW, tasks: [], habits, logs }), habits);
    expect(items.map((item) => [item.title, item.done])).toEqual([["read", true], ["stretch", false], ["water", false]]);
  });
});

describe("focusPlan", () => {
  const since = NOW.getTime();
  it("ends with the task's own time", () => {
    expect(focusPlan({ estimated_minutes: 60 }, at(16, 38).getTime(), since)).toEqual({
      end: at(16, 38).getTime(),
      minutes: 38,
      text: "until 4:38 pm",
    });
  });
  it("counts its estimate when that time has passed or there is none", () => {
    expect(focusPlan({ estimated_minutes: 45 }, null, since)).toMatchObject({ minutes: 45, end: at(16, 45).getTime() });
    expect(focusPlan({ estimated_minutes: 45 }, at(15).getTime(), since).minutes).toBe(45);
    expect(focusPlan(null, null, since).text).toBe("of about 30 min");
  });
});
