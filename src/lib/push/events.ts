// Server-only: notifications about Google Calendar events, part of the scheduler pass.
import type { SupabaseClient } from "@supabase/supabase-js";
import { listCalendarItems } from "@/lib/calendarServer";
import { getCalendarClient, isInvalidGrant, markCalendarRevoked } from "@/lib/google-calendar";
import { dedupeEvents, type CalendarEvent } from "@/lib/schedule";
import { sendToUser, type PushPayload } from "./send";
import { localClock } from "./time";

const MINUTE = 60_000;
/** After this, an event that has begun is no news. Two runs of the 5-minute job fit in it. */
const LATE_LIMIT_MS = 10 * MINUTE;
const KEEP_MS = 2 * 24 * 60 * MINUTE;

/** Pure: which events to tell about now. All-day events have no moment to ring at. */
export function dueEvents(events: CalendarEvent[], leadMinutes: number, now: Date): CalendarEvent[] {
  const t = now.getTime();
  return events.filter((event) => {
    if (event.allDay) return false;
    const start = Date.parse(event.start);
    return start - leadMinutes * MINUTE <= t && start > t - LATE_LIMIT_MS;
  });
}

/** The start is part of it, so an event that is moved rings again. */
export const eventKey = (event: CalendarEvent) => `${event.id}@${new Date(event.start).toISOString()}`;

export function eventPayload(event: CalendarEvent, now: Date, timeZone: string): PushPayload {
  const start = new Date(event.start);
  const mins = Math.round((start.getTime() - now.getTime()) / MINUTE);
  const time = start.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone });
  const when = mins <= 0 ? "Starting now" : `Starts at ${time} (in ${mins} min)`;
  return {
    title: event.title,
    body: event.location ? `${when}\n${event.location}` : when,
    url: `/calendar?day=${localClock(timeZone, start).day}`,
    tag: `event-${event.id}`,
  };
}

/** Sends what is due for one user, and returns how many events a device was told about. */
export async function remindOfEvents(db: SupabaseClient, userId: string, timeZone: string, now: Date): Promise<number> {
  const { data: settings, error } = await db
    .from("user_settings")
    .select("google_calendar_connected, calendar_ids, event_lead_minutes")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw new Error(`Failed to read calendar settings: ${error.message}`);
  const lead = settings?.event_lead_minutes as number | null | undefined;
  if (!settings?.google_calendar_connected || lead === null || lead === undefined) return 0;

  const google = await getCalendarClient(userId);
  if (!google) return 0;
  const ids: string[] = settings.calendar_ids?.length ? settings.calendar_ids : ["primary"];
  const from = new Date(now.getTime() - LATE_LIMIT_MS).toISOString();
  // Google leaves out what starts exactly at the end.
  const to = new Date(now.getTime() + (lead + 1) * MINUTE).toISOString();
  let found: CalendarEvent[];
  try {
    found = (await listCalendarItems(google, ids, from, to)).events;
  } catch (e) {
    if (!isInvalidGrant(e)) throw e;
    await markCalendarRevoked(userId);
    return 0;
  }

  // Tasks have reminders of their own.
  const due = dueEvents(dedupeEvents(found, []), lead, now);
  let sent = 0;
  for (const event of due) {
    // Claimed first, so an overlapping run can't send it too.
    const { data: claimed, error: claimError } = await db
      .from("event_reminders")
      .upsert({ user_id: userId, event_key: eventKey(event) }, { onConflict: "user_id,event_key", ignoreDuplicates: true })
      .select("event_key");
    if (claimError) throw new Error(`Failed to note an event reminder: ${claimError.message}`);
    if (!claimed?.length) continue;
    if ((await sendToUser(db, userId, eventPayload(event, now, timeZone))) > 0) sent++;
  }
  if (due.length) {
    const old = new Date(now.getTime() - KEEP_MS).toISOString();
    await db.from("event_reminders").delete().eq("user_id", userId).lt("sent_at", old).select("event_key");
  }
  return sent;
}
