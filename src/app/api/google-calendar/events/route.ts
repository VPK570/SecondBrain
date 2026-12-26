import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { CalendarRevokedError, getCalendarClient, listEvents } from "@/lib/google-calendar";
import { dedupeEvents } from "@/lib/schedule";

const MAX_RANGE_MS = 31 * 24 * 60 * 60 * 1000;

// Browsers may reuse a response for 5 minutes; the client also refreshes every 5 minutes.
// Vary keeps the next person to sign in on this device from getting it.
const CACHE = { "Cache-Control": "private, max-age=300", Vary: "Cookie, Authorization" };

/** GET /api/google-calendar/events?from=ISO&to=ISO → { connected, events } */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const from = request.nextUrl.searchParams.get("from") ?? "";
  const to = request.nextUrl.searchParams.get("to") ?? "";
  const fromMs = Date.parse(from);
  const toMs = Date.parse(to);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs) || toMs <= fromMs || toMs - fromMs > MAX_RANGE_MS) {
    return NextResponse.json({ error: "invalid_range" }, { status: 400 });
  }

  const { data: settings, error: settingsError } = await supabase
    .from("user_settings")
    .select("google_calendar_connected, calendar_ids")
    .eq("user_id", user.id)
    .maybeSingle();
  if (settingsError) return NextResponse.json({ error: settingsError.message }, { status: 500 });
  if (!settings?.google_calendar_connected) {
    return NextResponse.json({ connected: false, events: [] }, { headers: CACHE });
  }

  let calendar;
  try {
    calendar = await getCalendarClient(user.id);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
  if (!calendar) return NextResponse.json({ connected: false, events: [] });

  const calendarIds: string[] = settings.calendar_ids?.length ? settings.calendar_ids : ["primary"];

  try {
    const [events, { data: synced }] = await Promise.all([
      listEvents(user.id, calendar, calendarIds, new Date(fromMs).toISOString(), new Date(toMs).toISOString()),
      supabase
        .from("tasks")
        .select("google_calendar_event_id")
        .eq("user_id", user.id)
        .not("google_calendar_event_id", "is", null),
    ]);
    const taskEventIds = (synced ?? []).map((t) => t.google_calendar_event_id as string);
    return NextResponse.json({ connected: true, events: dedupeEvents(events, taskEventIds) }, { headers: CACHE });
  } catch (e) {
    if (e instanceof CalendarRevokedError) {
      return NextResponse.json({ connected: false, revoked: true, events: [] });
    }
    return NextResponse.json({ error: "calendar_fetch_failed" }, { status: 502 });
  }
}
