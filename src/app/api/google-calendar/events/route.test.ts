import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  settings: { google_calendar_connected: true, calendar_ids: ["primary"] } as object | null,
  settingsError: null as { message: string; code: string } | null,
  /** Google events that belong to the user's tasks. */
  taskEventIds: [] as string[],
  connected: true,
}));

const google = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
  insert: vi.fn(),
  patch: vi.fn(),
  move: vi.fn(),
  delete: vi.fn(),
}));
const markCalendarRevoked = vi.hoisted(() => vi.fn(async () => undefined));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: state.user } }) },
    from: (table: string) => {
      const filters: Record<string, unknown> = {};
      const tasks = () => {
        const id = filters.google_calendar_event_id;
        const ids = id === undefined ? state.taskEventIds : state.taskEventIds.filter((x) => x === id);
        return { data: ids.map((x) => ({ id: "t", google_calendar_event_id: x })), error: null };
      };
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => {
          filters[column] = value;
          return query;
        },
        not: async () => tasks(),
        limit: async () => tasks(),
        maybeSingle: async () => ({ data: state.settings, error: state.settingsError }),
      };
      if (table !== "tasks" && table !== "user_settings") throw new Error(`unexpected table ${table}`);
      return query;
    },
  }),
}));

vi.mock("@/lib/google-calendar", () => ({
  getCalendarClient: async () => (state.connected ? { events: google } : null),
  isInvalidGrant: (e: { message?: string }) => !!e?.message?.includes("invalid_grant"),
  markCalendarRevoked,
}));

import { NextRequest } from "next/server";
import { DELETE, GET, PATCH, POST } from "./route";

const URL_ = "http://localhost/api/google-calendar/events";
const send = (method: string, body: unknown) => new NextRequest(URL_, { method, body: JSON.stringify(body) });
const remove = (query: string) => new NextRequest(`${URL_}?${query}`, { method: "DELETE" });
const load = (query = "from=2026-12-27T00:00:00Z&to=2026-12-28T00:00:00Z") => new NextRequest(`${URL_}?${query}`);
const failure = (status: number, reason: string) =>
  Object.assign(new Error("secret detail"), { response: { status, data: { error: { errors: [{ reason }] } } } });

const times = { start: "2026-12-27T11:45:00.000Z", end: "2026-12-27T12:45:00.000Z", allDay: false };
const raw = {
  id: "e1",
  summary: "Project call",
  start: { dateTime: times.start },
  end: { dateTime: times.end },
  organizer: { self: true },
  attendees: [{ email: "a@example.com" }],
};

beforeEach(() => {
  state.user = { id: "u1" };
  state.settings = { google_calendar_connected: true, calendar_ids: ["primary"] };
  state.settingsError = null;
  state.taskEventIds = [];
  state.connected = true;
  markCalendarRevoked.mockClear();
  Object.values(google).forEach((fn) => fn.mockReset());
  google.list.mockResolvedValue({ data: { accessRole: "owner", summary: "Mine", items: [raw] } });
  google.get.mockResolvedValue({ data: raw });
  google.insert.mockImplementation(async ({ requestBody }) => ({ data: { ...raw, ...requestBody, id: "made" } }));
  google.patch.mockImplementation(async ({ requestBody }) => ({ data: { ...raw, ...requestBody } }));
  google.move.mockResolvedValue({ data: raw });
  google.delete.mockResolvedValue({ data: "" });
});

describe("every method", () => {
  it("answers 401 to strangers and never asks Google", async () => {
    state.user = null;
    const answers = await Promise.all([
      GET(load()),
      POST(send("POST", { title: "x", ...times })),
      PATCH(send("PATCH", { id: "e1", calendarId: "primary", title: "x" })),
      DELETE(remove("id=e1&calendarId=primary")),
    ]);
    expect(answers.map((r) => r.status)).toEqual([401, 401, 401, 401]);
    Object.values(google).forEach((fn) => expect(fn).not.toHaveBeenCalled());
  });
});

describe("GET", () => {
  it("lists events and calendars, and is never cached", async () => {
    state.settings = { google_calendar_connected: true, calendar_ids: ["primary", "class@example.com"] };
    google.list.mockImplementation(async ({ calendarId }) => ({
      data:
        calendarId === "primary"
          ? { accessRole: "owner", items: [raw, { ...raw, id: "t", summary: "[SB] Task" }] }
          : { accessRole: "reader", summary: "Classes", items: [{ ...raw, id: "c1", summary: "OS lecture" }] },
    }));
    const res = await GET(load());
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(await res.json()).toMatchObject({
      connected: true,
      events: [{ id: "e1" }, { id: "c1", calendarId: "class@example.com", lock: "read-only" }],
      calendars: [
        { id: "primary", name: "Main calendar", writable: true },
        { id: "class@example.com", name: "Classes", writable: false },
      ],
    });
  });

  it("keeps the other calendars when one is gone", async () => {
    state.settings = { google_calendar_connected: true, calendar_ids: ["primary", "gone@example.com"] };
    google.list.mockImplementation(async ({ calendarId }) => {
      if (calendarId !== "primary") throw failure(404, "notFound");
      return { data: { accessRole: "owner", items: [raw] } };
    });
    expect((await (await GET(load())).json()).events).toHaveLength(1);
  });

  it("tells not connected, revoked and failed apart", async () => {
    state.settings = null;
    expect(await (await GET(load())).json()).toEqual({ connected: false, events: [] });

    state.settings = { google_calendar_connected: true, calendar_ids: null };
    google.list.mockRejectedValue(new Error("invalid_grant"));
    expect(await (await GET(load())).json()).toEqual({ connected: false, revoked: true, events: [] });
    expect(markCalendarRevoked).toHaveBeenCalledWith("u1");

    google.list.mockRejectedValue(failure(500, "backendError"));
    const res = await GET(load());
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "calendar_fetch_failed" });
  });

  it("names a missing column, and refuses odd ranges", async () => {
    state.settingsError = { message: "column user_settings.calendar_ids does not exist", code: "42703" };
    expect(await (await GET(load())).json()).toMatchObject({ code: "42703" });
    expect((await GET(load("from=x&to=y"))).status).toBe(400);
    expect((await GET(load("from=2026-01-01T00:00:00Z&to=2026-03-01T00:00:00Z"))).status).toBe(400);
  });
});

describe("POST", () => {
  it("adds an event without emailing anyone", async () => {
    const res = await POST(send("POST", { title: " Lab ", ...times }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      event: { id: "made", calendarId: "primary", title: "Lab", ...times, htmlLink: null, location: null, guests: true },
    });
    expect(google.insert).toHaveBeenCalledWith({
      calendarId: "primary",
      sendUpdates: "none",
      requestBody: { summary: "Lab", start: { date: null, dateTime: times.start }, end: { date: null, dateTime: times.end } },
    });
  });

  it("refuses bad input before asking Google", async () => {
    const res = await POST(send("POST", { title: "Lab", ...times, end: times.start }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "bad_times" });
    expect(google.insert).not.toHaveBeenCalled();
  });

  it("refuses calendars that can't be written to or found", async () => {
    const other = { title: "Lab", ...times, calendarId: "class@example.com" };
    google.list.mockResolvedValue({ data: { accessRole: "reader" } });
    const readOnly = await POST(send("POST", other));
    expect([readOnly.status, await readOnly.json()]).toEqual([403, { error: "read_only" }]);

    google.list.mockRejectedValue(failure(404, "notFound"));
    const unknown = await POST(send("POST", other));
    expect([unknown.status, await unknown.json()]).toEqual([404, { error: "calendar_gone" }]);
    expect(google.insert).not.toHaveBeenCalled();
  });

  it("says when Google isn't connected, or no longer is", async () => {
    google.insert.mockRejectedValue(new Error("invalid_grant"));
    const revoked = await POST(send("POST", { title: "Lab", ...times }));
    expect([revoked.status, await revoked.json()]).toEqual([409, { error: "calendar_revoked" }]);
    expect(markCalendarRevoked).toHaveBeenCalledWith("u1");

    state.connected = false;
    const off = await POST(send("POST", { title: "Lab", ...times }));
    expect([off.status, await off.json()]).toEqual([400, { error: "calendar_not_connected" }]);
  });

  it("hides what Google said", async () => {
    google.insert.mockRejectedValue(failure(500, "backendError"));
    const res = await POST(send("POST", { title: "Lab", ...times }));
    expect([res.status, await res.text()]).toEqual([502, '{"error":"calendar_save_failed"}']);
  });
});

describe("PATCH", () => {
  const ref = { id: "e1", calendarId: "primary" };
  const patch = (body: object) => PATCH(send("PATCH", { ...ref, ...body }));

  it("sends only what changed, and emails guests only when asked", async () => {
    await patch({ title: "Standup" });
    expect(google.patch).toHaveBeenLastCalledWith({
      calendarId: "primary",
      eventId: "e1",
      sendUpdates: "none",
      requestBody: { summary: "Standup" },
    });
    await patch({ ...times, notifyGuests: true });
    const sent = google.patch.mock.lastCall![0];
    expect(sent.sendUpdates).toBe("all");
    expect(Object.keys(sent.requestBody)).toEqual(["start", "end"]);
  });

  it("changes one occurrence of a repeating event, never all of them", async () => {
    google.get.mockResolvedValue({ data: { ...raw, id: "e1_20261227", recurringEventId: "e1" } });
    expect((await PATCH(send("PATCH", { ...ref, id: "e1_20261227", title: "x" }))).status).toBe(200);
    expect(google.patch.mock.lastCall![0].eventId).toBe("e1_20261227");

    google.get.mockResolvedValue({ data: { ...raw, recurrence: ["RRULE:FREQ=DAILY"] } });
    const all = await patch({ title: "x" });
    expect([all.status, await all.json()]).toEqual([409, { error: "whole_series" }]);
  });

  it("leaves the events of tasks alone", async () => {
    state.taskEventIds = ["e1"];
    expect(await (await patch({ title: "x" })).json()).toEqual({ error: "task_event" });
    state.taskEventIds = [];
    google.get.mockResolvedValue({ data: { ...raw, summary: "[SB] Pay rent" } });
    expect(await (await patch({ title: "x" })).json()).toEqual({ error: "task_event" });
    expect(google.patch).not.toHaveBeenCalled();
  });

  it("refuses events that belong to someone else", async () => {
    google.get.mockResolvedValue({ data: { ...raw, organizer: { email: "prof@example.com" } } });
    const res = await patch({ title: "x" });
    expect([res.status, await res.json()]).toEqual([403, { error: "invited" }]);
  });

  it("moves an event to another calendar, then changes it there", async () => {
    google.list.mockResolvedValue({ data: { accessRole: "writer" } });
    const res = await patch({ title: "x", moveTo: "work@example.com" });
    expect(google.move).toHaveBeenCalledWith({
      calendarId: "primary",
      eventId: "e1",
      destination: "work@example.com",
      sendUpdates: "none",
    });
    expect(google.patch.mock.lastCall![0].calendarId).toBe("work@example.com");
    expect((await res.json()).event).toMatchObject({ calendarId: "work@example.com", title: "x" });
  });

  it("doesn't move into a calendar that can only be read", async () => {
    google.list.mockResolvedValue({ data: { accessRole: "reader" } });
    expect((await patch({ moveTo: "class@example.com" })).status).toBe(403);
    expect(google.move).not.toHaveBeenCalled();
  });
});

describe("DELETE", () => {
  it("deletes without emailing anyone", async () => {
    expect((await DELETE(remove("id=e1&calendarId=primary"))).status).toBe(200);
    expect(google.delete).toHaveBeenCalledWith({ calendarId: "primary", eventId: "e1", sendUpdates: "none" });
  });

  it("is fine with an event that is already gone", async () => {
    google.get.mockRejectedValue(failure(404, "notFound"));
    expect((await DELETE(remove("id=e1&calendarId=primary"))).status).toBe(200);
    google.get.mockResolvedValue({ data: { ...raw, status: "cancelled" } });
    expect((await DELETE(remove("id=e1&calendarId=primary"))).status).toBe(200);
    expect(google.delete).not.toHaveBeenCalled();
  });

  it("doesn't delete the event of a task", async () => {
    state.taskEventIds = ["e1"];
    expect((await DELETE(remove("id=e1&calendarId=primary"))).status).toBe(409);
    expect(google.delete).not.toHaveBeenCalled();
  });
});
