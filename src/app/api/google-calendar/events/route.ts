import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { googleFailure, readCreate, readDelete, readUpdate, type Checked } from "@/lib/calendarRequest";
import { CalendarProblem, changeEvent, insertEvent, listCalendarItems, removeEvent } from "@/lib/calendarServer";
import { getCalendarClient, isInvalidGrant, markCalendarRevoked } from "@/lib/google-calendar";
import { dedupeEvents } from "@/lib/schedule";
import { createClient } from "@/lib/supabase/server";

/** Six weeks for a month view, and an hour for a clock change. */
const MAX_RANGE_MS = (42 * 24 + 1) * 60 * 60 * 1000;

// The app keeps its own copy. A browser's copy would bring back an event that was just changed.
const answer = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

/**
 * GET ?from=ISO&to=ISO → { connected, events, calendars }
 * `revoked: true` comes along when Google has just turned out to have ended the connection.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return answer({ error: "unauthorized" }, 401);

  const fromMs = Date.parse(request.nextUrl.searchParams.get("from") ?? "");
  const toMs = Date.parse(request.nextUrl.searchParams.get("to") ?? "");
  if (Number.isNaN(fromMs) || Number.isNaN(toMs) || toMs <= fromMs || toMs - fromMs > MAX_RANGE_MS) {
    return answer({ error: "invalid_range" }, 400);
  }

  const { data: settings, error: settingsError } = await supabase
    .from("user_settings")
    .select("google_calendar_connected, calendar_ids")
    .eq("user_id", user.id)
    .maybeSingle();
  if (settingsError) return answer({ error: settingsError.message, code: settingsError.code }, 500);
  if (!settings?.google_calendar_connected) return answer({ connected: false, events: [] });

  const calendarIds: string[] = settings.calendar_ids?.length ? settings.calendar_ids : ["primary"];

  try {
    const google = await getCalendarClient(user.id);
    if (!google) return answer({ connected: false, events: [] });
    const [{ events, calendars }, { data: synced }] = await Promise.all([
      listCalendarItems(google, calendarIds, new Date(fromMs).toISOString(), new Date(toMs).toISOString()),
      supabase
        .from("tasks")
        .select("google_calendar_event_id")
        .eq("user_id", user.id)
        .not("google_calendar_event_id", "is", null),
    ]);
    const taskEventIds = (synced ?? []).map((t) => t.google_calendar_event_id as string);
    return answer({ connected: true, events: dedupeEvents(events, taskEventIds), calendars });
  } catch (e) {
    if (isInvalidGrant(e)) {
      await markCalendarRevoked(user.id).catch(() => undefined);
      return answer({ connected: false, revoked: true, events: [] });
    }
    const { status, error } = googleFailure(e);
    if (error === "needs_reconnect" || error === "busy") return answer({ error }, status);
    return answer({ error: "calendar_fetch_failed" }, 502);
  }
}

type Google = NonNullable<Awaited<ReturnType<typeof getCalendarClient>>>;

/** The steps every change goes through: who is asking, is it valid, is Google connected, what went wrong. */
async function write<T>(
  read: () => Promise<Checked<T>> | Checked<T>,
  work: (google: Google, value: T, db: SupabaseClient, userId: string) => Promise<object>
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return answer({ error: "unauthorized" }, 401);

  const checked = await read();
  if (!checked.ok) return answer({ error: checked.error }, 400);

  try {
    const google = await getCalendarClient(user.id);
    if (!google) return answer({ error: "calendar_not_connected" }, 400);
    return answer(await work(google, checked.value, supabase, user.id));
  } catch (e) {
    if (isInvalidGrant(e)) {
      await markCalendarRevoked(user.id).catch(() => undefined);
      return answer({ error: "calendar_revoked" }, 409);
    }
    const { status, error } = e instanceof CalendarProblem ? e.failure : googleFailure(e);
    return answer({ error }, status);
  }
}

const body = (request: NextRequest): Promise<unknown> => request.json().catch(() => null);

/** POST { title, start, end, allDay, calendarId? } → { event } */
export async function POST(request: NextRequest) {
  return write(
    async () => readCreate(await body(request)),
    async (google, value) => ({ event: await insertEvent(google, value) })
  );
}

/**
 * PATCH { id, calendarId, title?, start?, end?, allDay?, moveTo?, notifyGuests? } → { event }
 * The id of one occurrence of a repeating event changes only that occurrence.
 */
export async function PATCH(request: NextRequest) {
  return write(
    async () => readUpdate(await body(request)),
    async (google, value, db, userId) => ({ event: await changeEvent(google, db, userId, value) })
  );
}

/** DELETE ?id=&calendarId=&notifyGuests=true → { ok: true } */
export async function DELETE(request: NextRequest) {
  return write(
    () => readDelete(request.nextUrl.searchParams),
    async (google, value, db, userId) => {
      await removeEvent(google, db, userId, value);
      return { ok: true };
    }
  );
}
