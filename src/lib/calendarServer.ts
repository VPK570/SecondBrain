// Server-only: reading and changing Google Calendar events for the calendar screen.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { calendar_v3 } from "googleapis";
import {
  canWrite,
  googleTimes,
  toCalendarItem,
  type CalendarItem,
  type CalendarSource,
  type EventLock,
} from "@/lib/calendarEvent";
import { googleFailure, type CreateRequest, type EventRef, type Failure, type UpdateRequest } from "@/lib/calendarRequest";
import { SYNCED_TASK_PREFIX } from "@/lib/schedule";

type Google = calendar_v3.Calendar;

/** A reason to say no that we found ourselves. */
export class CalendarProblem extends Error {
  constructor(readonly failure: Failure) {
    super(failure.error);
  }
}

const refuse = (status: number, error: string) => new CalendarProblem({ status, error });

const LOCKED: Record<EventLock, string> = {
  "read-only": "read_only",
  invited: "invited",
  google: "google_event",
};

/** The events of each calendar between two moments, and what may be done with each calendar. */
export async function listCalendarItems(google: Google, ids: string[], from: string, to: string) {
  const lists = await Promise.all(
    ids.map(async (calendarId) => {
      try {
        const { data } = await google.events.list({
          calendarId,
          timeMin: from,
          timeMax: to,
          singleEvents: true,
          orderBy: "startTime",
          maxResults: 2500,
        });
        return { calendarId, data };
      } catch (e) {
        // One calendar that was deleted or unshared must not hide the others.
        if (ids.length > 1 && googleFailure(e).status === 404) return null;
        throw e;
      }
    })
  );

  let events: CalendarItem[] = [];
  const calendars: CalendarSource[] = [];
  lists.forEach((list) => {
    if (!list) return;
    const { calendarId, data } = list;
    calendars.push({
      id: calendarId,
      name: calendarId === "primary" ? "Main calendar" : data.summary || calendarId,
      writable: canWrite(data.accessRole),
    });
    events = events.concat(
      (data.items ?? [])
        .map((raw) => toCalendarItem(raw, calendarId, data.accessRole))
        .filter((item): item is CalendarItem => item !== null)
    );
  });
  return { events, calendars };
}

/**
 * What the user may do in a calendar. Read from an event list, because older
 * connections aren't allowed to ask for the list of calendars.
 */
async function accessRole(google: Google, calendarId: string): Promise<string> {
  if (calendarId === "primary") return "owner";
  try {
    const { data } = await google.events.list({ calendarId, maxResults: 1, fields: "accessRole" });
    return data.accessRole ?? "none";
  } catch (e) {
    if (googleFailure(e).status === 404) throw refuse(404, "calendar_gone");
    throw e;
  }
}

async function writableRole(google: Google, calendarId: string) {
  const role = await accessRole(google, calendarId);
  if (!canWrite(role)) throw refuse(403, LOCKED["read-only"]);
  return role;
}

const guestEmails = (notify: boolean) => (notify ? "all" : "none");

export async function insertEvent(google: Google, { title, times, calendarId }: CreateRequest) {
  const role = await writableRole(google, calendarId);
  const { data } = await google.events.insert({
    calendarId,
    sendUpdates: guestEmails(false),
    requestBody: { summary: title, ...googleTimes(times) },
  });
  return toCalendarItem(data, calendarId, role);
}

/** Finds an event, and refuses the ones that may not be changed from here. */
async function findEditable(google: Google, db: SupabaseClient, userId: string, { id, calendarId }: EventRef) {
  const [{ data: raw }, role, mirrored] = await Promise.all([
    google.events.get({ calendarId, eventId: id }),
    accessRole(google, calendarId),
    db.from("tasks").select("id").eq("user_id", userId).eq("google_calendar_event_id", id).limit(1),
  ]);
  if (mirrored.error) throw refuse(500, "calendar_save_failed");
  if (mirrored.data?.length || raw.summary?.indexOf(SYNCED_TASK_PREFIX) === 0) throw refuse(409, "task_event");
  // The screen only knows single occurrences. This would change every one of them.
  if (raw.recurrence?.length) throw refuse(409, "whole_series");
  const item = toCalendarItem(raw, calendarId, role);
  if (!item) throw refuse(404, "event_gone");
  if (item.lock) throw refuse(403, LOCKED[item.lock]);
  return { item, role };
}

/** Changes only what is asked for. Guests, reminders, video links and the rest stay as they are. */
export async function changeEvent(google: Google, db: SupabaseClient, userId: string, request: UpdateRequest) {
  const { id: eventId, title, times, moveTo, notifyGuests } = request;
  const found = await findEditable(google, db, userId, request);
  const sendUpdates = guestEmails(notifyGuests);
  let { calendarId } = request;
  let { role } = found;
  let saved: calendar_v3.Schema$Event | null = null;

  if (moveTo) {
    if (found.item.repeats) throw refuse(409, "cannot_move");
    role = await writableRole(google, moveTo);
    saved = (await google.events.move({ calendarId, eventId, destination: moveTo, sendUpdates })).data;
    calendarId = moveTo;
  }
  if (title !== undefined || times) {
    const requestBody: calendar_v3.Schema$Event = { ...(times && googleTimes(times)) };
    if (title !== undefined) requestBody.summary = title;
    saved = (await google.events.patch({ calendarId, eventId, sendUpdates, requestBody })).data;
  }
  return saved && toCalendarItem(saved, calendarId, role);
}

export async function removeEvent(google: Google, db: SupabaseClient, userId: string, ref: EventRef) {
  try {
    await findEditable(google, db, userId, ref);
    await google.events.delete({
      calendarId: ref.calendarId,
      eventId: ref.id,
      sendUpdates: guestEmails(ref.notifyGuests),
    });
  } catch (e) {
    const failure = e instanceof CalendarProblem ? e.failure : googleFailure(e);
    // Already deleted somewhere else: that is what was asked for.
    if (failure.error !== "event_gone") throw e;
  }
}
