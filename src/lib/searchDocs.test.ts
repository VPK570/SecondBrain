import { describe, expect, it, vi } from "vitest";
import type { Task } from "./queries";
import type { CalendarEvent } from "./schedule";

const calls = vi.hoisted(() => [] as unknown[][]);
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => {
    const query: unknown = new Proxy(
      {},
      { get: (_t, name) => (...args: unknown[]) => (calls.push([name, ...args]), query) }
    );
    return query;
  },
}));
vi.mock("@/lib/queries", () => ({ HISTORY_DAYS: 400 }));

import { findOlderTasks } from "./olderTasks";
import { eventDoc, eventsIn, inboxDoc, taskDoc } from "./searchDocs";

const now = new Date(2026, 11, 27, 12, 0);
const event = (id: string, more: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id,
  calendarId: "c",
  title: id,
  start: new Date(2026, 11, 28, 17, 15).toISOString(),
  end: new Date(2026, 11, 28, 18, 0).toISOString(),
  allDay: false,
  htmlLink: null,
  location: null,
  ...more,
});

describe("docs", () => {
  it("describe a task by project and deadline, until it is finished", () => {
    const task = { id: "t", title: "Viva", status: "todo", due_date: "2020-05-06T00:00:00+00:00", projects: { id: "p", title: "College" } };
    expect(taskDoc(task as Task).sub).toMatch(/^Task, College, due Wed 6 May 2020$/);
    expect(taskDoc({ ...task, status: "done" } as Task)).toMatchObject({ sub: "Finished task, College", done: true });
  });

  it("use the first line of an inbox item as its name", () => {
    expect(inboxDoc({ id: "i", body: "Bike\nfront tyre", created_at: "" } as never)).toMatchObject({ title: "Bike", text: "Bike\nfront tyre" });
  });
});

describe("events", () => {
  it("open their local day and say when they are", () => {
    expect(eventDoc(event("Dentist"), now)).toMatchObject({ href: "/calendar?day=2026-12-28", sub: "Calendar, Tomorrow, 5:15 pm", done: false });
    const allDay = event("Trip", { allDay: true, start: "2026-12-26", end: "2026-12-27" });
    expect(eventDoc(allDay, now)).toMatchObject({ href: "/calendar?day=2026-12-26", sub: "Calendar, Yesterday", done: true });
  });

  it("are gathered once each, without the ones made for tasks", () => {
    const answers = [{ events: [event("a"), event("[SB] Viva")] }, null, { events: [event("a"), event("b")] }, { connected: false }, 5];
    expect(eventsIn(answers).map((e) => e.id)).toEqual(["a", "b"]);
  });
});

it("older tasks: wildcards are escaped and typed text stays out of or()", () => {
  void findOlderTasks("u", " 50%  a_b,id.gt.0) ");
  const named = (name: string) => calls.filter((call) => call[0] === name).map((call) => call.slice(1));
  expect(named("ilike")).toEqual([
    ["title", "%50\\%%"],
    ["title", "%a\\_b,id.gt.0)%"],
  ]);
  expect(named("or")).toHaveLength(1);
  expect(String(named("or")[0][0])).toMatch(/^completed_at\.lt\.\d{4}-\d\d-\d\d,and\(completed_at\.is\.null,created_at\.lt\.\d{4}-\d\d-\d\d\)$/);
});
