// A student's Wednesday, for the tests in this folder.
import type { Task } from "@/lib/queries";
import type { SmartContext } from "./types";

/** Wednesday 30 December 2026, 4:22 pm where the test runs. */
export const NOW = new Date(2026, 11, 30, 16, 22);

/** `days` after that Wednesday, at a time on the wall clock. */
export const at = (days: number, h: number, m = 0) => new Date(2026, 11, 30 + days, h, m).toISOString();

export function task(id: string, title: string, due_date: string | null, over: Partial<Task> = {}): Task {
  return { id, title, status: "todo", priority: "medium", due_date, scheduled_for: null, project_id: null, ...over };
}

const event = (id: string, title: string, start: string, end: string, location: string | null = null) => ({
  id, calendarId: "primary", title, start, end, allDay: false, htmlLink: null, location,
});

export function context(over: Partial<SmartContext> = {}): SmartContext {
  return {
    now: NOW,
    tasks: [
      task("gym", "Gym", at(0, 18)),
      task("maths", "Maths sheet", "2026-12-31"),
      // As the database gives back an all-day date.
      task("essay", "Essay outline", "2027-01-02T00:00:00+00:00"),
      task("books", "Renew library books", "2026-12-28"),
      task("mom", "Call mom", at(0, 19, 30)),
      task("lab", "Physics lab report", null, { priority: "high", estimated_minutes: 60 }),
      task("set", "Physics problem set", "2027-01-04"),
      task("mail", "Reply to internship email", at(-1, 17), { estimated_minutes: 15 }),
      task("fee", "Pay hostel fee", null, { status: "done", completed_at: at(-1, 11) }),
      task("wash", "Wash clothes", null, { status: "done", completed_at: at(0, 9) }),
    ],
    projects: [{ id: "school", title: "School" }],
    habits: [
      { id: "meditate", name: "Meditate", icon: "", frequency: "daily", target_count: 1, created_at: "" },
      { id: "read", name: "Read 20 pages", icon: "", frequency: "daily", target_count: 1, created_at: "" },
    ],
    habitLogs: [{ id: "l1", habit_id: "read", user_id: "u", logged_date: "2026-12-30", count: 1, notes: null }],
    notes: [
      { id: "wifi", title: "Wifi", body: "Hostel wifi password is banana42\nAsk the warden if it changes" },
      { id: "ideas", title: "Essay ideas", body: "Campus map" },
    ],
    events: [
      event("call", "Project call", at(0, 17, 15), at(0, 18)),
      event("dentist", "Dentist", at(1, 15), at(1, 15, 30), "City Clinic"),
      event("os", "Operating systems class", at(2, 10), at(2, 11)),
    ],
    sessions: [
      { title: "Maths sheet", started_at: at(0, 10), minutes: 50 },
      { title: "Essay outline", started_at: at(-1, 10), minutes: 30 },
    ],
    ready: { tasks: true, habits: true, notes: true, events: true, focus: true },
    calendarConnected: true,
    eventsFrom: "2026-12-30",
    eventsUntil: "2027-01-13",
    ...over,
  };
}
