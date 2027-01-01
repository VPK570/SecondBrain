// Server-only: one scheduler pass. Called every 5 minutes by Supabase pg_cron.
import type { SupabaseClient } from "@supabase/supabase-js";
import { isAllDayValue } from "@/lib/recurrence";
import { getOrCreateBrief } from "@/lib/brief/server";
import { remindOfEvents } from "./events";
import { sendToUser, type PushPayload } from "./send";
import { dailySlotDue, inQuietHours, localClock } from "./time";

export interface PushSettings {
  user_id: string;
  timezone: string | null;
  brief_push: boolean | null;
  brief_time: string | null;
  habit_nudge_time: string | null;
  reminder_lead_minutes: number | null;
  quiet_start: string | null;
  quiet_end: string | null;
  last_brief_push_on: string | null;
  last_habit_push_on: string | null;
}

interface ReminderTask {
  id: string;
  user_id: string;
  title: string;
  due_date: string;
}

/** Reminders are skipped if the tick only catches them this late (e.g. after quiet hours). */
const LATE_LIMIT_MS = 60 * 60 * 1000;
const MAX_LEAD_MS = 24 * 60 * 60 * 1000;

export interface TickReport {
  users: number;
  reminders: number;
  briefs: number;
  habits: number;
  events: number;
}

/** Pure: which tasks should be reminded about now for this user. */
export function dueReminders(tasks: ReminderTask[], leadMinutes: number, now: Date): ReminderTask[] {
  const t = now.getTime();
  return tasks.filter((task) => {
    if (isAllDayValue(task.due_date)) return false;
    const due = new Date(task.due_date).getTime();
    return due - leadMinutes * 60_000 <= t && due > t - LATE_LIMIT_MS;
  });
}

export function reminderPayload(task: ReminderTask, now: Date, timeZone: string): PushPayload {
  const due = new Date(task.due_date);
  const mins = Math.round((due.getTime() - now.getTime()) / 60_000);
  const when =
    mins <= 0
      ? "Due now"
      : `Due at ${due.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone })} (in ${mins} min)`;
  return { title: task.title, body: when, url: `/today?task=${task.id}`, tag: `task-${task.id}` };
}

/**
 * Atomically claims a daily slot so overlapping ticks never double-send:
 * only the update that flips the column from another value wins.
 */
async function claimDaily(db: SupabaseClient, userId: string, column: "last_brief_push_on" | "last_habit_push_on", day: string) {
  const { data } = await db
    .from("user_settings")
    .update({ [column]: day })
    .eq("user_id", userId)
    .or(`${column}.is.null,${column}.neq.${day}`)
    .select("user_id");
  return !!data?.length;
}

export async function runTick(db: SupabaseClient, now = new Date()): Promise<TickReport> {
  const report: TickReport = { users: 0, reminders: 0, briefs: 0, habits: 0, events: 0 };

  const { data: subs, error: subsError } = await db.from("push_subscriptions").select("user_id");
  if (subsError) throw new Error(`Failed to read subscriptions: ${subsError.message}`);
  const userIds = Array.from(new Set((subs ?? []).map((s) => s.user_id as string)));
  if (!userIds.length) return report;
  report.users = userIds.length;

  const [{ data: settingsRows, error: settingsError }, { data: taskRows, error: taskError }] = await Promise.all([
    db
      .from("user_settings")
      .select(
        "user_id, timezone, brief_push, brief_time, habit_nudge_time, reminder_lead_minutes, quiet_start, quiet_end, last_brief_push_on, last_habit_push_on"
      )
      .in("user_id", userIds),
    db
      .from("tasks")
      .select("id, user_id, title, due_date")
      .in("user_id", userIds)
      .is("notified_at", null)
      .neq("status", "done")
      .gt("due_date", new Date(now.getTime() - LATE_LIMIT_MS).toISOString())
      .lte("due_date", new Date(now.getTime() + MAX_LEAD_MS).toISOString())
      .limit(1000),
  ]);
  if (settingsError) throw new Error(`Failed to read settings: ${settingsError.message}`);
  if (taskError) throw new Error(`Failed to read tasks: ${taskError.message}`);

  const settingsByUser: Record<string, PushSettings> = {};
  for (const s of (settingsRows ?? []) as PushSettings[]) settingsByUser[s.user_id] = s;

  for (const userId of userIds) {
    const s: PushSettings = settingsByUser[userId] ?? {
      user_id: userId,
      timezone: "UTC",
      brief_push: true,
      brief_time: "08:00",
      habit_nudge_time: "20:00",
      reminder_lead_minutes: 10,
      quiet_start: null,
      quiet_end: null,
      last_brief_push_on: null,
      last_habit_push_on: null,
    };
    const tz = s.timezone || "UTC";
    const clock = localClock(tz, now);
    if (inQuietHours(clock.minutes, s.quiet_start, s.quiet_end)) continue;

    try {
      // Task reminders.
      const mine = ((taskRows ?? []) as ReminderTask[]).filter((t) => t.user_id === userId);
      for (const task of dueReminders(mine, s.reminder_lead_minutes ?? 10, now)) {
        // Claim first so a slow send can't be repeated by the next tick.
        const { data: claimed } = await db
          .from("tasks")
          .update({ notified_at: now.toISOString() })
          .eq("id", task.id)
          .is("notified_at", null)
          .select("id");
        if (!claimed?.length) continue;
        report.reminders += (await sendToUser(db, userId, reminderPayload(task, now, tz))) > 0 ? 1 : 0;
      }

      // Morning brief.
      if (s.brief_push !== false && dailySlotDue(clock.minutes, s.brief_time, clock.day, s.last_brief_push_on)) {
        if (await claimDaily(db, userId, "last_brief_push_on", clock.day)) {
          const { brief } = await getOrCreateBrief(db, userId, clock.day, clock.offset, { consumeQuota: async () => true });
          const top = brief.top3.length ? `\nStart with: ${brief.top3.join(", ")}` : "";
          await sendToUser(db, userId, {
            title: "Your day",
            body: brief.lines.slice(0, 2).join(" ") + top,
            url: "/today",
            tag: "daily-brief",
          });
          report.briefs++;
        }
      }

      // Evening habit nudge, only if daily habits are left.
      if (dailySlotDue(clock.minutes, s.habit_nudge_time, clock.day, s.last_habit_push_on)) {
        const left = await habitsLeft(db, userId, clock.day);
        if (left.length && (await claimDaily(db, userId, "last_habit_push_on", clock.day))) {
          await sendToUser(db, userId, {
            title: `${left.length} habit${left.length === 1 ? "" : "s"} left today`,
            body: left.slice(0, 4).join(", "),
            url: "/habits",
            tag: "habit-nudge",
          });
          report.habits++;
        }
      }
    } catch (e) {
      // One user's failure must not stop the others.
      console.error(`push tick failed for a user: ${(e as Error).message}`);
    }
    // On its own and last: trouble at Google must not stop the rest.
    try {
      report.events += await remindOfEvents(db, userId, tz, now);
    } catch (e) {
      console.error(`event reminders failed for a user: ${(e as Error).message}`);
    }
  }
  return report;
}

async function habitsLeft(db: SupabaseClient, userId: string, day: string): Promise<string[]> {
  const [{ data: habits }, { data: logs }] = await Promise.all([
    // All columns, because archived_at is missing until 020_habit_archive.sql has been run.
    db.from("habits").select("*").eq("user_id", userId).eq("frequency", "daily"),
    db.from("habit_logs").select("habit_id, count").eq("user_id", userId).eq("logged_date", day),
  ]);
  const done: Record<string, number> = {};
  for (const l of logs ?? []) done[l.habit_id] = (done[l.habit_id] ?? 0) + l.count;
  return (habits ?? [])
    .filter((h) => !h.archived_at && (done[h.id] ?? 0) < Math.max(1, h.target_count))
    .map((h) => h.name as string);
}
