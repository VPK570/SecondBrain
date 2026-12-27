import { Storage } from "happy-dom";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CaptureContext } from "@/components/layout/shell-context";
import type { PhoneAction } from "@/lib/native";
import type { PlanInput } from "@/lib/native/plan";
import type { Task } from "@/lib/queries";

type State = { rows: unknown[]; status: string; error: unknown; stale: boolean };

const fake = vi.hoisted(() => ({
  native: true,
  lists: {} as Record<string, State>,
  events: { events: [] as unknown[], status: "ready" },
  press: (() => {}) as (press: unknown) => void,
  launch: (() => {}) as (launch: { path?: string }) => void,
  syncPhone: vi.fn<(input: unknown) => Promise<void>>(async () => {}),
  push: vi.fn(),
  finishTask: vi.fn(),
  startFocus: vi.fn(),
  stopFocus: vi.fn(),
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: fake.push }) }));
vi.mock("@/lib/session", () => ({ useUser: () => ({ id: "u" }) }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("@/lib/native", () => ({
  isNative: () => fake.native,
  syncPhone: fake.syncPhone,
  getPhoneStatus: async () => null,
  onAction: (run: typeof fake.press) => {
    fake.press = run;
    return () => {};
  },
  onLaunchIntent: (run: typeof fake.launch) => {
    fake.launch = run;
    return () => {};
  },
}));
vi.mock("@/lib/queries", () => ({ HISTORY_DAYS: 400, useTasks: () => fake.lists.tasks }));
vi.mock("@/lib/habitQueries", () => ({ useHabits: () => fake.lists.habits, useHabitLogs: () => fake.lists.logs }));
vi.mock("@/lib/calendarClient", () => ({ useCalendarEvents: () => fake.events }));
vi.mock("@/lib/focus", async (original) => ({
  ...(await original<typeof import("@/lib/focus")>()),
  useFocusSessions: () => fake.lists.sessions,
  startFocus: fake.startFocus,
  stopFocus: fake.stopFocus,
}));
vi.mock("@/lib/taskActions", () => ({ finishTask: fake.finishTask, snoozeTask: vi.fn(), updateTask: vi.fn() }));
vi.mock("@/lib/habitActions", () => ({ setHabitCount: vi.fn() }));

import { PhoneSync } from "./PhoneSync";

vi.stubGlobal("localStorage", new Storage());

const soon = () => new Date(Date.now() + 3_600_000).toISOString();
const task = (id: string, more: Partial<Task> = {}): Task => ({
  id,
  title: `Task ${id}`,
  status: "todo",
  due_date: soon(),
  project_id: null,
  ...more,
});
const list = (rows: unknown[], status = "ready"): State => ({ rows, status, error: null, stale: false });
const press = (action: PhoneAction["action"], id: string): PhoneAction => ({ action, id, kind: "task", at: Date.now() });
const lastPlan = () => fake.syncPhone.mock.calls[fake.syncPhone.mock.calls.length - 1]?.[0] as PlanInput | undefined;

const openCapture = vi.fn();
let container: HTMLDivElement;
let root: Root;

const render = () =>
  act(async () =>
    root.render(
      <CaptureContext.Provider value={{ open: openCapture }}>
        <PhoneSync />
      </CaptureContext.Provider>
    )
  );
const wait = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
/** Long enough for the debounce. */
const settle = () => wait(750);

// The first import takes longer than the tests wait.
beforeAll(async () => void (await import("@/components/phone/InApp")), 30_000);

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers();
  window.localStorage.clear();
  window.localStorage.setItem("sb-phone-setup:v1", "done");
  vi.clearAllMocks();
  fake.native = true;
  fake.lists = { tasks: list([task("a"), task("b")]), habits: list([]), logs: list([]), sessions: list([]) };
  fake.events = { events: [], status: "ready" };
  fake.finishTask.mockImplementation(async (_user: string, t: Task) => ({ ...t, status: "done" }));
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
});

describe("PhoneSync", () => {
  it("does nothing on the website", async () => {
    fake.native = false;
    await render();
    await settle();
    expect(container.innerHTML).toBe("");
    expect(fake.syncPhone).not.toHaveBeenCalled();
  });

  it("sends the plan once the lists are there, and not while one is loading", async () => {
    fake.lists.habits = list([], "loading");
    await render();
    await settle();
    expect(fake.syncPhone).not.toHaveBeenCalled();

    fake.lists.habits = list([]);
    await render();
    await settle();
    expect(fake.syncPhone).toHaveBeenCalledTimes(1);
    expect(lastPlan()?.tasks.map((t) => t.id)).toEqual(["a", "b"]);
  });

  it("never sends when the tasks couldn't be loaded, but does without habits or timers", async () => {
    fake.lists.tasks = list([], "error");
    await render();
    await settle();
    expect(fake.syncPhone).not.toHaveBeenCalled();

    fake.lists.tasks = list([task("a")]);
    fake.lists.sessions = list([], "error");
    fake.lists.habits = list([], "error");
    await render();
    await settle();
    expect(lastPlan()?.tasks).toHaveLength(1);
  });

  it("keeps the events it knew when the calendar can't be reached", async () => {
    const lecture = { id: "e", title: "Lecture", start: soon(), end: soon(), allDay: false };
    fake.events = { events: [lecture], status: "ready" };
    await render();
    await settle();
    fake.events = { events: [], status: "error" };
    // Something else changes, so the phone gets a new plan.
    fake.lists.tasks = list([task("a")]);
    await render();
    await settle();
    expect(fake.syncPhone).toHaveBeenCalledTimes(2);
    expect(lastPlan()?.tasks).toHaveLength(1);
    expect(lastPlan()?.events).toHaveLength(1);
  });

  it("saves each press once, in order", async () => {
    await render();
    await settle();
    await act(async () => {
      fake.press(press("done", "a"));
      fake.press(press("done", "a"));
      fake.press(press("done", "b"));
      fake.press(press("done", "gone"));
    });
    await settle();
    expect(fake.finishTask.mock.calls.map(([, t]) => (t as Task).id)).toEqual(["a", "b"]);
    expect(window.localStorage.getItem("sb-presses:v1:u")).toBeNull();
  });

  it("keeps a press through a restart, and counts it in the plan until it is saved", async () => {
    fake.finishTask.mockResolvedValue(null);
    await render();
    await act(async () => fake.press(press("done", "a")));
    await settle();
    expect(lastPlan()?.tasks.map((t) => t.status)).toEqual(["done", "todo"]);
    expect(JSON.parse(window.localStorage.getItem("sb-presses:v1:u") ?? "[]")).toHaveLength(1);

    act(() => root.unmount());
    root = createRoot(container);
    fake.finishTask.mockImplementation(async (_user: string, t: Task) => t);
    await render();
    await settle();
    expect(fake.finishTask).toHaveBeenCalledTimes(2);
    expect(window.localStorage.getItem("sb-presses:v1:u")).toBeNull();
  });

  it("waits for the tasks before it saves a press", async () => {
    fake.lists.tasks = list([], "loading");
    await render();
    await act(async () => fake.press(press("done", "a")));
    await settle();
    expect(fake.finishTask).not.toHaveBeenCalled();
    fake.lists.tasks = list([task("a")]);
    await render();
    await settle();
    expect(fake.finishTask).toHaveBeenCalledTimes(1);
  });

  it("opens what the app was started for", async () => {
    await render();
    act(() => fake.launch({ path: "/habits" }));
    expect(fake.push).toHaveBeenCalledWith("/habits");
    act(() => fake.launch({ path: "/?capture=1" }));
    expect(openCapture).toHaveBeenCalledTimes(1);
    expect(fake.push).toHaveBeenCalledTimes(1);
  });

  it("opens the guide the first time, unless something else was asked for", async () => {
    window.localStorage.clear();
    await render();
    await wait(1300);
    expect(fake.push).toHaveBeenCalledWith("/settings/phone");

    act(() => root.unmount());
    root = createRoot(container);
    fake.push.mockClear();
    await render();
    act(() => fake.launch({ path: "/habits" }));
    await wait(1300);
    expect(fake.push.mock.calls).toEqual([["/habits"]]);
  });
});
