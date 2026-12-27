import { Storage } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { SWRConfig } from "swr";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api", () => ({ apiFetch }));
vi.mock("@/lib/session", () => ({ useUser: () => ({ id: "u1", name: "Sam", email: null }) }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ auth: { getSession: async () => ({ data: { session: { user: { id: "u1" } } }, error: null }) } }),
}));

import {
  createEvent,
  deleteEvent,
  isUnsaved,
  updateEvent,
  useCalendarEvents,
  type CalendarItem,
  type CalendarState,
} from "./calendarClient";
import { clearSavedRows } from "./savedRows";
import { __resetToasts, getToasts } from "./toast";

// Newer Node versions have an empty localStorage of their own that hides happy-dom's.
vi.stubGlobal("localStorage", new Storage());
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const at = (day: number, hour: number) => new Date(2027, 0, day, hour).toISOString();
const event = (id: string, more: Partial<CalendarItem> = {}): CalendarItem => ({
  id,
  calendarId: "primary",
  title: id,
  start: at(4, 10),
  end: at(4, 11),
  allDay: false,
  htmlLink: null,
  location: null,
  ...more,
});
const reply = (body: object, status = 200) => new Response(JSON.stringify(body), { status });
const isLoad = (init?: RequestInit) => !init?.method;

/** Google's side: what a load answers, and what the next change answers. */
let events: CalendarItem[];
let load: () => Response | Promise<Response>;
let save: (init: RequestInit, path: string) => Response | Promise<Response>;

let state: CalendarState;
let root: Root | null = null;
let day = "";
let dayNumber = 0;

function Probe({ of }: { of: string }) {
  state = useCalendarEvents(of);
  return null;
}
async function show(of: string) {
  root = createRoot(document.createElement("div"));
  await act(async () => root!.render(<SWRConfig value={{ shouldRetryOnError: false }}><Probe of={of} /></SWRConfig>));
}
async function hide() {
  await act(async () => root?.unmount());
  root = null;
}
const titles = () => state.events.map((e) => e.title);
const messages = () => getToasts().map((t) => t.message);

beforeEach(() => {
  localStorage.clear();
  clearSavedRows();
  __resetToasts();
  events = [event("call")];
  load = () => reply({ connected: true, events, calendars: [] });
  save = () => reply({ ok: true });
  apiFetch.mockReset();
  apiFetch.mockImplementation(async (path: string, init?: RequestInit) => (isLoad(init) ? load() : save(init!, path)));
  day = "2027-01-04";
  vi.setSystemTime(new Date(2027, 0, 4, 9));
});
afterEach(async () => {
  await hide();
  vi.useRealTimers();
});

// SWR's cache lives as long as the page, so each test looks at days of its own.
function freshDay() {
  dayNumber += 1;
  day = `2027-01-${String(4 + dayNumber).padStart(2, "0")}`;
  events = [event("call", { start: at(4 + dayNumber, 10), end: at(4 + dayNumber, 11) })];
  return 4 + dayNumber;
}

describe("useCalendarEvents", () => {
  it("doesn't know if it is connected until it hears from Google", async () => {
    freshDay();
    let answer: (r: Response) => void = () => {};
    load = () => new Promise<Response>((resolve) => (answer = resolve));
    await show(day);
    expect(state).toMatchObject({ connected: null, status: "loading", events: [], stale: false, error: null });
    await act(async () => answer(reply({ connected: true, events })));
    expect(state).toMatchObject({ connected: true, status: "ready" });
    expect(titles()).toEqual(["call"]);
  });

  it("tells nothing planned, not connected and failed apart", async () => {
    freshDay();
    events = [];
    await show(day);
    expect(state).toMatchObject({ connected: true, status: "ready", events: [], error: null });
    await hide();

    freshDay();
    load = () => reply({ connected: false, events: [] });
    await show(day);
    expect(state).toMatchObject({ connected: false, status: "ready", events: [], error: null });
    await hide();

    freshDay();
    load = () => reply({ error: "calendar_fetch_failed" }, 502);
    await show(day);
    expect(state).toMatchObject({ connected: null, status: "error", error: { kind: "unknown" } });
    expect(state.error!.message).not.toContain("calendar_fetch_failed");
  });

  it("explains a missing column and a lost sign-in", async () => {
    freshDay();
    load = () => reply({ error: "column user_settings.calendar_ids does not exist", code: "42703" }, 500);
    await show(day);
    expect(state.error).toMatchObject({ kind: "needs-migration", migration: "013_calendar_read.sql" });
    await hide();
    freshDay();
    load = () => reply({ error: "unauthorized" }, 401);
    await show(day);
    expect(state.error).toMatchObject({ kind: "signed-out" });
  });

  it("shows saved events when offline, until signing out", async () => {
    freshDay();
    const key = `sb-data:v1:calendarEvents:u1:${day}:1`;
    const answer = { connected: true, day, days: 1, events, calendars: [] };
    localStorage.setItem(key, JSON.stringify([answer]));
    load = () => Promise.reject(new TypeError("Failed to fetch"));
    await show(day);
    expect(state).toMatchObject({ connected: true, status: "ready", stale: true, error: { kind: "offline" } });
    expect(titles()).toEqual(["call"]);
    clearSavedRows();
    expect(localStorage.getItem(key)).toBeNull();
  });

  it("saves what it loads, and forgets days long gone", async () => {
    freshDay();
    const old = "sb-data:v1:calendarEvents:u1:2026-01-01:1";
    localStorage.setItem(old, "[]");
    localStorage.setItem("sb-data:v1:tasks:u1", "[]");
    await show(day);
    expect(localStorage.getItem(`sb-data:v1:calendarEvents:u1:${day}:1`)).toContain('"call"');
    expect(localStorage.getItem(old)).toBeNull();
    expect(localStorage.getItem("sb-data:v1:tasks:u1")).toBe("[]");
  });
});

describe("changing events", () => {
  it("shows a new event at once, then Google's version of it", async () => {
    const d = freshDay();
    await show(day);
    let answer: (r: Response) => void = () => {};
    save = () => new Promise<Response>((resolve) => (answer = resolve));
    const made = event("made", { title: "Lab", start: at(d, 14), end: at(d, 15) });
    let done: Promise<CalendarItem | null>;
    await act(async () => {
      done = createEvent({ title: "Lab", start: made.start, end: made.end, allDay: false });
    });
    expect(titles()).toEqual(["call", "Lab"]);
    expect(isUnsaved(state.events[1])).toBe(true);

    events = events.concat(made);
    await act(async () => {
      answer(reply({ event: made }));
      expect(await done).toEqual(made);
    });
    expect(state.events.map((e) => e.id)).toEqual(["call", "made"]);
    expect(messages()).toEqual(["Event added"]);
  });

  it("puts things back and says why when a change fails", async () => {
    const d = freshDay();
    await show(day);
    save = () => Promise.reject(new TypeError("Failed to fetch"));
    await act(async () => {
      expect(await updateEvent(state.events[0], { start: at(d, 16), end: at(d, 17), allDay: false })).toBeNull();
    });
    expect(state.events[0].start).toBe(at(d, 10));
    expect(messages()).toEqual(["Couldn't change the event: You're offline, or the server can't be reached."]);

    save = () => reply({ error: "read_only" }, 403);
    await act(async () => {
      expect(await deleteEvent(state.events[0])).toBe(false);
    });
    expect(titles()).toEqual(["call"]);
    expect(messages()[1]).toBe("Couldn't delete the event: This calendar can only be read, not changed.");
  });

  it("offers Undo, which sends the old times back", async () => {
    const d = freshDay();
    await show(day);
    const sent: Record<string, unknown>[] = [];
    save = (init) => {
      const body = JSON.parse(init.body as string);
      sent.push(body);
      events = [{ ...events[0], start: body.start, end: body.end }];
      return reply({ event: events[0] });
    };
    await act(async () => {
      await updateEvent(state.events[0], { start: at(d, 16), end: at(d, 17), allDay: false }, { message: "Moved to 4 pm" });
    });
    expect(state.events[0].start).toBe(at(d, 16));
    expect(sent[0]).toEqual({ id: "call", calendarId: "primary", start: at(d, 16), end: at(d, 17), allDay: false });
    expect(messages()).toEqual(["Moved to 4 pm"]);

    await act(async () => getToasts()[0].action!.run());
    expect(state.events[0].start).toBe(at(d, 10));
    expect(sent[1]).toMatchObject({ start: at(d, 10), end: at(d, 11), title: "call" });
  });

  it("takes an event off a day it no longer touches, and deletes", async () => {
    const d = freshDay();
    await show(day);
    save = () => reply({ event: { ...events[0], start: at(d + 1, 10), end: at(d + 1, 11) } });
    load = () => reply({ connected: true, events: [] });
    await act(async () => {
      await updateEvent(state.events[0], { start: at(d + 1, 10), end: at(d + 1, 11), allDay: false });
    });
    expect(titles()).toEqual([]);

    const paths: string[] = [];
    save = (_init, path) => {
      paths.push(path);
      return reply({ ok: true });
    };
    await act(async () => {
      expect(await deleteEvent(event("call"), { notifyGuests: true })).toBe(true);
    });
    expect(paths).toEqual(["/api/google-calendar/events?id=call&calendarId=primary&notifyGuests=true"]);
  });
});
