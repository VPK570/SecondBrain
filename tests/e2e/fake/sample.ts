import type { Row } from "./db";

/** The browser's clock stands still at Wednesday 30 December 2026, 4:22 pm in India. */
export const NOW = "2026-12-30T16:22:00+05:30";
export const TIME_ZONE = "Asia/Kolkata";

export const USER = {
  id: "00000000-0000-4000-8000-000000000001",
  aud: "authenticated",
  role: "authenticated",
  email: "sam@example.com",
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: { full_name: "Sam Rivers" },
  created_at: "2026-01-01T00:00:00Z",
};

/** "id("task", 3)" is the same every time, so tests can link to a row. */
const GROUPS = ["project", "task", "inbox", "note", "habit", "log", "focus", "subject", "topic", "study", "test", "assignment"];
export const id = (group: string, n: number) =>
  `00000000-0000-4000-8${String(GROUPS.indexOf(group) + 1).padStart(3, "0")}-${String(n).padStart(12, "0")}`;

const DAY_MS = 86_400_000;
/** "YYYY-MM-DD", `offset` days from the day of the tests. */
export const day = (offset: number) => new Date(Date.parse("2026-12-30T00:00:00Z") + offset * DAY_MS).toISOString().slice(0, 10);
/** A moment on that day, in India. */
export const at = (offset: number, time: string) => new Date(`${day(offset)}T${time}:00+05:30`).toISOString();
/** How Postgres gives back a deadline without a time. */
const allDay = (offset: number) => `${day(offset)}T00:00:00+00:00`;

function rows(group: string, list: Row[]): Row[] {
  return list.map((row, i) => ({
    id: id(group, i + 1),
    user_id: USER.id,
    created_at: at(-20 + i, "09:00"),
    updated_at: at(-20 + i, "09:00"),
    ...row,
  }));
}

const task = (title: string, more: Row = {}): Row => ({
  title,
  status: "todo",
  priority: "low",
  due_date: null,
  scheduled_for: null,
  completed_at: null,
  snoozed_until: null,
  project_id: null,
  content: null,
  checklist: [],
  estimated_minutes: null,
  is_unsure: false,
  google_calendar_event_id: null,
  recurrence_rule: null,
  recurrence_parent_id: null,
  ...more,
});

const done = (offset: number, time: string) => ({ status: "done", completed_at: at(offset, time) });

/** A student's week. Every list has something in it, including the awkward cases. */
export function sampleTables(): Record<string, Row[]> {
  const [college, home, blog] = [1, 2, 3].map((n) => id("project", n));
  const [read, stretch, water] = [1, 2, 3].map((n) => id("habit", n));
  const [os, dbms] = [1, 2].map((n) => id("subject", n));

  const logs: Row[] = [];
  for (let back = 1; back <= 24; back++) {
    logs.push({ habit_id: read, logged_date: day(-back), count: 1, notes: null });
    if (back <= 5) logs.push({ habit_id: stretch, logged_date: day(-back), count: 1, notes: null });
    if (back % 3) logs.push({ habit_id: water, logged_date: day(-back), count: 6, notes: null });
  }

  return {
    projects: rows("project", [
      { title: "College", status: "active", notes: null },
      { title: "Home", status: "active", notes: null },
      { title: "Blog", status: "paused", notes: null },
    ]),
    tasks: rows("task", [
      task("Finish DSA problem set", { due_date: at(0, "16:00"), estimated_minutes: 60, priority: "high", project_id: college, status: "in_progress" }),
      task("DBMS assignment", { due_date: allDay(0), estimated_minutes: 90, priority: "high", project_id: college }),
      task("Call the bank", { due_date: at(0, "19:30") }),
      task("Renew library books", { due_date: allDay(-2), project_id: college }),
      task("Buy printer paper", { scheduled_for: day(0), project_id: home }),
      task("Pay the hostel mess bill", { due_date: allDay(2), priority: "medium", recurrence_rule: "monthly:1" }),
      task("Outline blog post", { project_id: blog, checklist: [{ id: "a", text: "Pick a topic", done: true }, { id: "b", text: "Write the headings", done: false }] }),
      task("Prepare viva answers", { due_date: allDay(6), project_id: college }),
      task("Compare the interdisciplinary requirements documentation for the internationalisation workshop", { project_id: college }),
      task("Water the plants", done(0, "08:40")),
      task("Send the lab photos", { ...done(-1, "18:10"), project_id: college }),
      task("Book train tickets", { is_unsure: true, due_date: allDay(5) }),
    ]),
    inbox_items: rows("inbox", [
      { body: "Look into cheap standing desks", source: "typed", state: "inbox", suggested_type: "idea", extracted_data: {}, converted_task_id: null, processed_at: null },
      { body: "https://example.com/a-long-article-about-operating-systems", source: "share", state: "inbox", suggested_type: null, extracted_data: {}, converted_task_id: null, processed_at: null },
    ]),
    notes: rows("note", [
      { title: "Hostel wifi", body: "Name: north-wing\nAsk at the desk for the new password", pinned: true, found_again: false },
      { title: "Ideas for the robotics stall", body: "Line follower, sorting arm\nhttps://example.com/stall", pinned: false, found_again: false },
      { title: "", body: "Seat numbers are on the second page of the hall ticket", pinned: false, found_again: true },
    ]),
    habits: rows("habit", [
      { name: "Read 20 pages", icon: "", frequency: "daily", target_count: 1, archived_at: null },
      { name: "Stretch", icon: "", frequency: "daily", target_count: 1, archived_at: null },
      { name: "Drink water", icon: "", frequency: "daily", target_count: 8, archived_at: null },
      { name: "Learn the ukulele", icon: "", frequency: "daily", target_count: 1, archived_at: at(-3, "10:00") },
    ]),
    habit_logs: rows("log", logs),
    focus_sessions: rows("focus", [
      { task_id: id("task", 1), title: "Finish DSA problem set", started_at: at(0, "10:00"), ended_at: at(0, "10:45") },
      { task_id: id("task", 2), title: "DBMS assignment", started_at: at(-1, "15:00"), ended_at: at(-1, "16:10") },
    ]),
    subjects: rows("subject", [
      { name: "Operating systems", exam_date: day(12), color: "#6F9BFF" },
      { name: "Databases", exam_date: null, color: "#FFC52E" },
    ]),
    topics: rows("topic", [
      { subject_id: os, name: "Deadlocks", parent_id: null, confidence: "weak", last_studied_at: at(-9, "17:00") },
      { subject_id: os, name: "Paging", parent_id: null, confidence: "medium", last_studied_at: at(-3, "17:00") },
      { subject_id: dbms, name: "Normal forms", parent_id: null, confidence: "not_started", last_studied_at: null },
    ]),
    study_sessions: rows("study", [
      { subject_id: os, duration_minutes: 50, notes: "Banker's algorithm", date: day(-1) },
      { subject_id: dbms, duration_minutes: 30, notes: null, date: day(-3) },
    ]),
    session_topics: [],
    assessments: rows("test", [
      { subject_id: os, title: "Unit test 2", type: "exam", date: day(5), max_marks: 50, obtained_marks: null, notes: null },
      { subject_id: dbms, title: "Quiz 1", type: "quiz", date: day(-8), max_marks: 20, obtained_marks: 17, notes: null },
    ]),
    assignments: rows("assignment", [
      { subject_id: dbms, title: "ER diagram", due_date: day(3), status: "todo", priority: "high" },
      { subject_id: os, title: "Scheduler report", due_date: day(-6), status: "done", priority: "medium" },
    ]),
    user_settings: [{ user_id: USER.id, google_calendar_connected: true, calendar_ids: ["primary"] }],
    daily_briefs: [],
    push_subscriptions: [],
  };
}

const event = (n: number, title: string, start: string, end: string, more: Row = {}): Row => ({
  id: `event-${n}`,
  calendarId: "primary",
  title,
  start,
  end,
  allDay: start.length === 10,
  htmlLink: `https://calendar.google.com/event?eid=${n}`,
  location: null,
  ...more,
});

export const sampleEvents = (): Row[] => [
  event(1, "Winter break", day(0), day(3)),
  event(2, "Project call", at(0, "17:15"), at(0, "17:45"), { repeats: true, guests: true }),
  event(3, "OS lab", at(0, "18:00"), at(0, "20:00"), { calendarId: "college", lock: "read_only", location: "Lab 3" }),
  event(4, "Dentist", at(1, "11:00"), at(1, "11:30")),
];

export const CALENDARS = [
  { id: "primary", name: "Personal", writable: true, primary: true },
  { id: "college", name: "College timetable", writable: false, primary: false },
];
