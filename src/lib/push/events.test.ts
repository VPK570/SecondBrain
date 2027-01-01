import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  client: vi.fn(),
  revoked: vi.fn(),
  send: vi.fn(),
}));
vi.mock("@/lib/calendarServer", () => ({ listCalendarItems: mocks.list }));
vi.mock("@/lib/google-calendar", () => ({
  getCalendarClient: mocks.client,
  isInvalidGrant: (e: Error) => e.message === "invalid_grant",
  markCalendarRevoked: mocks.revoked,
}));
vi.mock("./send", () => ({ sendToUser: mocks.send }));

import type { SupabaseClient } from "@supabase/supabase-js";
import type { CalendarEvent } from "@/lib/schedule";
import { dueEvents, eventKey, eventPayload, remindOfEvents } from "./events";

const now = new Date("2026-03-10T10:00:00Z");
const event = (id: string, start: string, more: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id,
  calendarId: "primary",
  title: id,
  start,
  end: "2026-03-10T12:00:00Z",
  allDay: false,
  htmlLink: null,
  location: null,
  ...more,
});

describe("dueEvents", () => {
  it("picks events inside the lead time that haven't long begun", () => {
    const events = [
      event("in10", "2026-03-10T10:10:00Z"),
      event("in11", "2026-03-10T10:11:00Z"),
      event("began5", "2026-03-10T09:55:00Z"),
      event("began10", "2026-03-10T09:50:00Z"),
      event("offset", "2026-03-10T15:35:00+05:30"),
      event("allday", "2026-03-10", { allDay: true }),
    ];
    expect(dueEvents(events, 10, now).map((e) => e.id)).toEqual(["in10", "began5", "offset"]);
  });
});

describe("eventPayload", () => {
  it("names the local time and place, and opens the local day", () => {
    const late = event("Night call", "2026-03-10T19:00:00Z", { location: "Room 4" });
    expect(eventPayload(late, new Date("2026-03-10T18:50:00Z"), "Asia/Kolkata")).toEqual({
      title: "Night call",
      body: "Starts at 12:30 AM (in 10 min)\nRoom 4",
      url: "/calendar?day=2026-03-11",
      tag: "event-Night call",
    });
  });
  it("says so when it has begun", () => {
    expect(eventPayload(event("x", "2026-03-10T09:58:00Z"), now, "UTC").body).toBe("Starting now");
  });
});

describe("remindOfEvents", () => {
  let settings: Record<string, unknown>;
  let keys: string[];

  /** Just enough of a database: the settings row, and a table that remembers keys. */
  const db = {
    from(table: string) {
      if (table === "user_settings") {
        const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: settings, error: null }) };
        return query;
      }
      const old = { eq: () => old, lt: () => old, select: async () => ({ data: [], error: null }) };
      return {
        upsert: ({ event_key }: { event_key: string }) => ({
          select: async () => {
            if (keys.includes(event_key)) return { data: [], error: null };
            keys.push(event_key);
            return { data: [{ event_key }], error: null };
          },
        }),
        delete: () => old,
      };
    },
  } as unknown as SupabaseClient;
  const run = () => remindOfEvents(db, "u", "UTC", now);

  beforeEach(() => {
    vi.clearAllMocks();
    settings = { google_calendar_connected: true, calendar_ids: ["work"], event_lead_minutes: 10 };
    keys = [];
    mocks.client.mockResolvedValue({});
    mocks.send.mockResolvedValue(1);
    mocks.list.mockResolvedValue({ events: [event("call", "2026-03-10T10:05:00Z")] });
  });

  it("tells about an event once, and again when it is moved", async () => {
    expect(await run()).toBe(1);
    expect(await run()).toBe(0);
    mocks.list.mockResolvedValue({ events: [event("call", "2026-03-10T10:08:00Z")] });
    expect(await run()).toBe(1);
    expect(mocks.send).toHaveBeenCalledTimes(2);
    expect(mocks.list.mock.calls[0][1]).toEqual(["work"]);
  });

  it("leaves out the app's own tasks", async () => {
    mocks.list.mockResolvedValue({ events: [event("t", "2026-03-10T10:05:00Z", { title: "[SB] Essay" })] });
    expect(await run()).toBe(0);
  });

  it.each([{ event_lead_minutes: null }, { google_calendar_connected: false }])("doesn't ask Google with %o", async (off) => {
    Object.assign(settings, off);
    expect(await run()).toBe(0);
    expect(mocks.client).not.toHaveBeenCalled();
  });

  it("marks a connection that Google has ended", async () => {
    mocks.list.mockRejectedValue(new Error("invalid_grant"));
    expect(await run()).toBe(0);
    expect(mocks.revoked).toHaveBeenCalledWith("u");
  });
});

it("the key is the same however the start is written", () => {
  expect(eventKey(event("a", "2026-03-10T15:35:00+05:30"))).toBe(eventKey(event("a", "2026-03-10T10:05:00Z")));
});
