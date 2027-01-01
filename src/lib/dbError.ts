import { isNetworkError } from "@/lib/offline/queue";

/** The parts of a Supabase error this file looks at. */
export interface DbError {
  message: string;
  code?: string | null;
}

export interface LoadError {
  kind: "offline" | "signed-out" | "needs-migration" | "unknown";
  message: string;
  /** File in docs/migrations to run, for "needs-migration". */
  migration?: string;
}

const TABLES: Record<string, string> = {
  projects: "001_full_setup.sql",
  tasks: "001_full_setup.sql",
  habits: "005_habits.sql",
  habit_logs: "005_habits.sql",
  user_settings: "006_user_settings.sql",
  subjects: "007_study_tables.sql",
  topics: "007_study_tables.sql",
  study_sessions: "007_study_tables.sql",
  session_topics: "007_study_tables.sql",
  assessments: "007_study_tables.sql",
  assignments: "007_study_tables.sql",
  inbox_items: "008_mobile_foundation.sql",
  user_secrets: "010_secure_tokens.sql",
  ai_usage: "012_ai_usage.sql",
  daily_briefs: "014_daily_briefs.sql",
  push_subscriptions: "015_push.sql",
  notes: "017_notes.sql",
  focus_sessions: "018_focus_sessions.sql",
  event_reminders: "022_event_reminders.sql",
};

const COLUMNS: Record<string, string> = {
  "projects.notes": "003_add_missing_columns.sql",
  "tasks.priority": "003_add_missing_columns.sql",
  "tasks.updated_at": "003_add_missing_columns.sql",
  "tasks.scheduled_for": "008_mobile_foundation.sql",
  "tasks.completed_at": "008_mobile_foundation.sql",
  "tasks.snoozed_until": "008_mobile_foundation.sql",
  "tasks.google_calendar_event_id": "008_mobile_foundation.sql",
  "tasks.checklist": "009_task_detail.sql",
  "tasks.estimated_minutes": "009_task_detail.sql",
  "tasks.recurrence_rule": "011_recurrence.sql",
  "tasks.recurrence_parent_id": "011_recurrence.sql",
  "tasks.notified_at": "015_push.sql",
  "tasks.client_id": "016_capture_client_id.sql",
  "inbox_items.client_id": "016_capture_client_id.sql",
  "inbox_items.note_made_at": "017_notes.sql",
  "habits.archived_at": "020_habit_archive.sql",
  "user_settings.calendar_ids": "013_calendar_read.sql",
  "user_settings.timezone": "008_mobile_foundation.sql",
  "user_settings.brief_push": "015_push.sql",
  "user_settings.brief_time": "015_push.sql",
  "user_settings.habit_nudge_time": "015_push.sql",
  "user_settings.reminder_lead_minutes": "015_push.sql",
  "user_settings.quiet_start": "015_push.sql",
  "user_settings.quiet_end": "015_push.sql",
  "user_settings.last_brief_push_on": "015_push.sql",
  "user_settings.last_habit_push_on": "015_push.sql",
  "user_settings.phone_seen_at": "021_phone_reminders.sql",
  "user_settings.event_lead_minutes": "022_event_reminders.sql",
};

/** Lets the app reach its tables. New Supabase projects don't allow that on their own. */
export const GRANTS_MIGRATION = "019_grants.sql";

const FUNCTIONS: Record<string, string> = {
  consume_ai_quota: "012_ai_usage.sql",
};

// Postgres: undefined column / undefined table. PostgREST: column / table /
// function missing from its schema cache.
const MISSING = ["42703", "42P01", "PGRST202", "PGRST204", "PGRST205"];

/** Also the code for a row that Row Level Security refused, so the text has to match too. */
const NOT_ALLOWED = "42501";
const NOT_GRANTED = /permission denied for (?:table|relation|view) /i;

// PostgREST rejected the sign-in token (invalid, missing or expired).
const BAD_TOKEN = ["PGRST301", "PGRST302", "PGRST303"];

/** The migration that adds whatever the error says is missing, if we know it. */
export function migrationFor(message: string): string | undefined {
  let m = message.match(/could not find the function (?:\w+\.)?(\w+)/i);
  if (m) return FUNCTIONS[m[1]];

  m =
    message.match(/column "?(\w+)"? of relation "?(\w+)"? does not exist/i) ??
    message.match(/could not find the '(\w+)' column of '(\w+)'/i);
  if (m) return COLUMNS[`${m[2]}.${m[1]}`] ?? TABLES[m[2]];

  m = message.match(/column (\w+)\.(\w+) does not exist/i);
  // PostgREST numbers joined tables: "projects_1" is still projects.
  if (m) {
    const table = m[1].replace(/_\d+$/, "");
    return COLUMNS[`${table}.${m[2]}`] ?? TABLES[table];
  }

  m = message.match(/(?:relation|table) ['"]?(?:\w+\.)?(\w+)['"]?/i);
  return m ? TABLES[m[1]] : undefined;
}

function asDbError(error: unknown): DbError {
  if (error && typeof error === "object" && "message" in error) {
    const e = error as DbError;
    return { message: String(e.message ?? ""), code: e.code };
  }
  return { message: error ? String(error) : "" };
}

function needsMigration(migration: string): LoadError {
  return {
    kind: "needs-migration",
    migration,
    message: `Your database needs an update: run docs/migrations/${migration} in the Supabase SQL Editor.`,
  };
}

/** Turn any failed load into something worth showing. */
export function toLoadError(error: unknown): LoadError {
  const { message, code } = asDbError(error);

  if (code === NOT_ALLOWED && NOT_GRANTED.test(message)) return needsMigration(GRANTS_MIGRATION);
  if (code && MISSING.indexOf(code) !== -1) {
    const migration = migrationFor(message);
    return migration
      ? needsMigration(migration)
      : {
          kind: "needs-migration",
          message: `Your database needs an update: run the files in docs/migrations you haven't run yet, in the Supabase SQL Editor. (${message})`,
        };
  }
  if ((code && BAD_TOKEN.indexOf(code) !== -1) || /jwt expired/i.test(message)) return SIGNED_OUT;
  if (isNetworkError(message)) return OFFLINE;

  if (!isReadable(message)) {
    return { kind: "unknown", message: "The server didn't answer properly. Try again in a minute." };
  }
  return { kind: "unknown", message: `Something went wrong while loading. (${message})` };
}

/** False for no text at all, or a gateway's HTML error page. */
function isReadable(message: string) {
  return message !== "" && !/^\s*</.test(message);
}

export const SIGNED_OUT: LoadError = {
  kind: "signed-out",
  message: "You're signed out. Sign in again to continue.",
};

export const OFFLINE: LoadError = {
  kind: "offline",
  message: "You're offline, or the server can't be reached.",
};

/** Text for a failed save: the friendly message when we have one, else what the database said. */
export function describeDbError(error: unknown, known: LoadError = toLoadError(error)): string {
  const { message } = asDbError(error);
  return known.kind === "unknown" && isReadable(message) ? message : known.message;
}
