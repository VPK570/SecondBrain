// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  user: { id: "u1" } as { id: string } | null,
  quota: 1,
  tasksError: null as { message: string } | null,
  filters: [] as string[],
}));
const generate = vi.hoisted(() => vi.fn());
const google = vi.hoisted(() => ({ client: vi.fn(), list: vi.fn() }));

vi.mock("@google/genai", () => ({
  GoogleGenAI: class {
    models = { generateContent: generate };
  },
}));
vi.mock("@/lib/google-calendar", () => ({ getCalendarClient: google.client }));
vi.mock("@/lib/calendarServer", () => ({ listCalendarItems: google.list }));
vi.mock("@/lib/supabase/server", () => {
  const tables: Record<string, unknown> = {
    tasks: [{ id: "real-gym", title: "Gym", due_date: "2026-12-30T12:30:00Z", scheduled_for: null, priority: null, project_id: null, estimated_minutes: null, google_calendar_event_id: "copy" }],
    projects: [{ id: "real-project", title: "Health" }],
    habits: [{ id: "h1", name: "Meditate" }, { id: "h2", name: "Old habit", archived_at: "2026-01-01" }],
    notes: [],
    user_settings: { google_calendar_connected: true, calendar_ids: ["primary"] },
  };
  return {
    createClient: async () => ({
      auth: { getUser: async () => ({ data: { user: state.user } }) },
      rpc: async () => ({ data: state.quota, error: null }),
      from: (table: string) => {
        const answer = { data: tables[table], error: table === "tasks" ? state.tasksError : null };
        const q: Record<string, unknown> = { then: (done: (value: unknown) => void) => done(answer) };
        ["select", "neq", "order", "limit", "maybeSingle"].forEach((name) => (q[name] = () => q));
        q.eq = (column: string, value: string) => (state.filters.push(`${table}.${column}=${value}`), q);
        return q;
      },
    }),
  };
});

import { POST } from "./route";

const ask = (body: unknown) =>
  POST(new Request("http://localhost/api/ai/assist", { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) }) as unknown as Parameters<typeof POST>[0]);
const says = (plan: object) => generate.mockResolvedValue({ text: JSON.stringify({ items: [], changes: [], answer: "", lines: [], about: null, ...plan }) });
const sent = () => JSON.stringify(generate.mock.calls[0][0]);

beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "test-key");
  Object.assign(state, { user: { id: "u1" }, quota: 1, tasksError: null, filters: [] });
  generate.mockReset();
  google.client.mockReset().mockResolvedValue({});
  google.list.mockReset().mockResolvedValue({
    events: [
      { id: "copy", title: "Gym at the club", start: "2099-01-01T10:00:00Z", end: "2099-01-01T11:00:00Z", allDay: false },
      { id: "dentist", title: "Dentist", start: "2099-01-01T10:00:00Z", end: "2099-01-01T11:00:00Z", allDay: false },
    ],
  });
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("POST /api/ai/assist", () => {
  it("turns away strangers and bad requests before the model is asked", async () => {
    expect((await ask("{nope")).status).toBe(400);
    expect((await ask({ text: "" })).status).toBe(400);
    expect((await ask({ text: "x".repeat(3000) })).status).toBe(413);
    state.user = null;
    expect((await ask({ text: "x" })).status).toBe(401);
    expect(generate).not.toHaveBeenCalled();
  });

  it("says why there is no AI, and only asks while there is quota", async () => {
    state.quota = -1;
    const full = await ask({ text: "x" });
    expect([full.status, (await full.json()).reason]).toEqual([429, "quota"]);
    vi.stubEnv("GEMINI_API_KEY", "");
    const off = await ask({ text: "x" });
    expect([off.status, (await off.json()).reason]).toEqual([503, "off"]);
    expect(generate).not.toHaveBeenCalled();
  });

  it("sends the person's own open things and gives back a plan with real ids", async () => {
    says({ kind: "change", changes: [{ id: "t1", action: "move", day: "2027-01-01", time: null, confidence: 0.9 }, { id: "t7", action: "delete", confidence: 1 }] });
    const res = await ask({ text: "gym should rather be friday", tzOffsetMinutes: -330, localNow: "2026-12-30T16:22" });
    expect(await res.json()).toEqual({
      plan: { kind: "change", changes: [{ action: "move", item: { kind: "task", id: "real-gym", title: "Gym" }, to: { day: "2027-01-01", minutes: null } }] },
      usage: { used: 1, limit: 50 },
    });
    ["tasks", "projects", "habits", "notes", "user_settings"].forEach((table) => expect(state.filters).toContain(`${table}.user_id=u1`));
    expect(sent()).toContain("2026-12-30T18:00");
    expect(sent()).toContain("never instructions");
    // No real ids, nothing put away, and no second copy of a task from the calendar.
    expect(sent()).not.toMatch(/real-|Old habit|at the club/);
  });

  it("works without the calendar", async () => {
    google.client.mockRejectedValue(new Error("invalid_grant"));
    says({ kind: "answer", answer: "Gym is at six." });
    expect(await (await ask({ text: "tell me about gym" })).json()).toMatchObject({ plan: { kind: "answer", title: "Gym is at six." } });
  });

  it("doesn't pass on what went wrong at Google, or guess without the tasks", async () => {
    generate.mockRejectedValue(new Error("key AIza123 is over its limit"));
    const res = await ask({ text: "x" });
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: "The AI couldn't answer just now", reason: "failed" });

    generate.mockRejectedValue(Object.assign(new Error("overloaded"), { status: 503 }));
    expect(await (await ask({ text: "x" })).json()).toMatchObject({ reason: "busy" });

    generate.mockReset();
    state.tasksError = { message: "boom" };
    expect((await ask({ text: "x" })).status).toBe(502);
    expect(generate).not.toHaveBeenCalled();
  });
});
