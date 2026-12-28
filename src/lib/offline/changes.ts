// Changes made without a connection, without React, storage or network so they
// can be tested. outbox.ts keeps them on the device, rows.ts shows them in the
// lists, and sendChanges.ts sends them.
//
// Every change is kept as it was made and never edited afterwards. squash()
// joins those of one row when it is time to show or send them, so a change made
// while others are being sent can't get lost.

/** Parents come first: the database refuses a row whose parent isn't there yet. */
const TABLES = [
  "projects",
  "subjects",
  "habits",
  "topics",
  "tasks",
  "study_sessions",
  "session_topics",
  "assessments",
  "assignments",
  "habit_logs",
  "focus_sessions",
  "notes",
  "inbox_items",
] as const;

export type ChangedTable = (typeof TABLES)[number];
export type Values = Record<string, unknown>;

export interface NewChange {
  userId: string;
  table: ChangedTable;
  /** The row's id. For habit_logs "<habit>:<day>", for session_topics "<session>:<topic>". */
  rowId: string;
  kind: "add" | "edit" | "remove";
  /** The columns to write. */
  values: Values;
  /** Stops a timer, unless another device already did. */
  onlyRunning?: boolean;
}

export interface Change extends NewChange {
  id: string;
  /** When it was made, in ms. No two are the same, so this is also their order. */
  at: number;
}

/** Everything that waits for one row, as a single change. */
export interface RowChange extends NewChange {
  /** The changes it is made of. */
  ids: string[];
  /** When the first one was made. */
  at: number;
  /** Added and removed again, so there is nothing to tell anyone about. */
  cameToNothing?: boolean;
}

export const add = (userId: string, table: ChangedTable, rowId: string, values: Values): NewChange => ({
  userId,
  table,
  rowId,
  kind: "add",
  values,
});
export const edit = (userId: string, table: ChangedTable, rowId: string, values: Values): NewChange => ({
  userId,
  table,
  rowId,
  kind: "edit",
  values,
});
export const remove = (userId: string, table: ChangedTable, rowId: string): NewChange => ({
  userId,
  table,
  rowId,
  kind: "remove",
  values: {},
});

/** A habit's check-in has no id of its own until the database gives it one. */
export const checkInId = (habitId: string, day: string) => `${habitId}:${day}`;

// ── Joining ──────────────────────────────────────────────────────────

function join(before: RowChange, next: Change): RowChange {
  const ids = before.ids.concat(next.id);
  if (next.kind === "remove") {
    const cameToNothing = before.kind === "add" || before.cameToNothing;
    return { ...next, ids, at: before.at, values: {}, cameToNothing };
  }
  // Nothing can be edited after it is gone.
  if (before.kind === "remove") return next.kind === "add" ? { ...next, ids, at: before.at } : { ...before, ids };
  return {
    ...before,
    ids,
    kind: before.kind === "add" ? "add" : next.kind,
    values: { ...before.values, ...next.values },
    onlyRunning: before.onlyRunning && next.onlyRunning,
  };
}

/** One change per row, in the order the database accepts them. */
export function squash(changes: Change[]): RowChange[] {
  const byRow: Record<string, RowChange> = {};
  changes
    .slice()
    .sort((a, b) => a.at - b.at)
    .forEach((change) => {
      const row = `${change.userId}:${change.table}:${change.rowId}`;
      const { id, ...rest } = change;
      byRow[row] = byRow[row] ? join(byRow[row], change) : { ...rest, ids: [id] };
    });
  const place = ({ table, kind }: RowChange) =>
    kind === "remove" ? 2 * TABLES.length - TABLES.indexOf(table) : TABLES.indexOf(table);
  return Object.keys(byRow)
    .map((row) => byRow[row])
    .sort((a, b) => place(a) - place(b) || a.at - b.at);
}

/**
 * Whether `next` has to wait too: something earlier for the same row still
 * does, it belongs to a row the database doesn't have yet, or it removes a row
 * that something waiting belongs to.
 */
export function mustWaitFor(changes: Change[], next: NewChange[]): boolean {
  if (!changes.length) return false;
  const rows = new Set<string>();
  const added = new Set<unknown>();
  const used = new Set<unknown>();
  changes.forEach(({ table, rowId, kind, values }) => {
    rows.add(`${table}:${rowId}`);
    if (kind === "add") added.add(rowId);
    Object.keys(values).forEach((column) => used.add(values[column]));
  });
  return next.some(
    ({ table, rowId, kind, values }) =>
      rows.has(`${table}:${rowId}`) ||
      Object.keys(values).some((column) => added.has(values[column])) ||
      (kind === "remove" && used.has(rowId))
  );
}

// ── Showing ──────────────────────────────────────────────────────────

/** The names of the lists in the cache. "tasks:<user>", "projectTasks:<user>:<project>" and so on. */
const LISTS: Record<string, ChangedTable> = {
  projects: "projects",
  subjects: "subjects",
  habits: "habits",
  topics: "topics",
  tasks: "tasks",
  projectTasks: "tasks",
  studySessions: "study_sessions",
  assessments: "assessments",
  assignments: "assignments",
  habitLogs: "habit_logs",
  focus_sessions: "focus_sessions",
  notes: "notes",
  inbox_items: "inbox_items",
};

/** The starts of the keys of all lists that show rows of `table`. */
export const listsOf = (table: ChangedTable, userId: string) =>
  Object.keys(LISTS)
    .filter((name) => LISTS[name] === table)
    .map((name) => `${name}:${userId}`);

/** What the database fills in by itself. */
const BLANK: Partial<Record<ChangedTable, Values>> = {
  projects: { status: "active", notes: null },
  habits: { icon: "✓", frequency: "daily", target_count: 1, archived_at: null },
  topics: { parent_id: null, confidence: "not_started", last_studied_at: null },
  tasks: {
    status: "todo",
    priority: null,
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
  },
  study_sessions: { notes: null },
  assessments: { max_marks: null, obtained_marks: null, notes: null },
  assignments: { status: "todo", priority: "medium" },
  habit_logs: { count: 1, notes: null },
  focus_sessions: { task_id: null, ended_at: null },
  notes: { title: "", body: "", pinned: false },
  inbox_items: { source: "typed", state: "inbox", suggested_type: null, extracted_data: {}, converted_task_id: null, processed_at: null },
};

type Row = Values & { id: string };

const rowIdOf = (table: ChangedTable, row: Row) =>
  table === "habit_logs" ? checkInId(String(row.habit_id), String(row.logged_date)) : row.id;

function newRow({ table, rowId, values, userId, at }: RowChange): Row {
  const made = new Date(at).toISOString();
  return { created_at: made, updated_at: made, ...BLANK[table], ...values, user_id: userId, id: rowId };
}

/** Only one timer runs at a time, so starting one stops the one before it. */
function oneTimer(rows: Row[]): Row[] {
  const startOf = (row: Row) => new Date(String(row.started_at)).getTime();
  const running = rows.filter((row) => !row.ended_at).sort((a, b) => startOf(b) - startOf(a));
  if (running.length < 2) return rows;
  return rows.map((row) => {
    const i = running.indexOf(row);
    return i > 0 ? { ...row, ended_at: running[i - 1].started_at } : row;
  });
}

/**
 * The rows of one list with the waiting changes in them. Returns the same array
 * when there are none for it. `saved` gives the rows of another list.
 */
export function withChanges<T>(
  key: string,
  rows: T[],
  changes: Change[],
  saved: (key: string) => unknown[] | undefined = () => undefined
): T[] {
  const [name, userId, projectId] = key.split(":");
  const table = LISTS[name];
  const mine = table ? changes.filter((change) => change.table === table && change.userId === userId) : [];
  if (!mine.length) return rows;

  let projects: { id: string; title: string }[] | undefined;
  /** Task rows carry the name of their project. */
  const finish = (row: Row, { values }: RowChange): Row => {
    if (table !== "tasks" || !("project_id" in values)) return row;
    const projectsKey = `projects:${userId}`;
    projects ??= withChanges(projectsKey, (saved(projectsKey) ?? []) as { id: string; title: string }[], changes);
    const project = projects.filter(({ id }) => id === row.project_id)[0];
    return { ...row, projects: project ? { id: project.id, title: project.title } : null };
  };

  let list = (rows as unknown as Row[]).slice();
  squash(mine).forEach((change) => {
    const { kind, rowId, values } = change;
    const at = list.findIndex((row) => rowIdOf(table, row) === rowId);
    if (kind === "remove") {
      if (at >= 0) list.splice(at, 1);
    } else if (at >= 0) {
      if (!change.onlyRunning || !list[at].ended_at) list[at] = finish({ ...list[at], ...values }, change);
    } else if (kind === "add") {
      list.unshift(finish(newRow(change), change));
    } else if (projectId && values.project_id === projectId) {
      // Moved into this project, so the rest of it is in the list of all tasks.
      const known = (saved(`tasks:${userId}`) as Row[] | undefined)?.filter((row) => row.id === rowId)[0];
      if (known) list.unshift(finish({ ...known, ...values }, change));
    }
  });
  if (projectId) list = list.filter((row) => row.project_id === projectId);
  if (table === "focus_sessions") list = oneTimer(list);
  return list as unknown as T[];
}

/** What a message calls the row, if that is known. */
export function nameOf({ values }: Pick<NewChange, "values">, row?: unknown): string | null {
  const known = { ...(row as Values | undefined), ...values };
  const name = known.title || known.name || known.body;
  return typeof name === "string" ? name.split("\n")[0].slice(0, 60) : null;
}
