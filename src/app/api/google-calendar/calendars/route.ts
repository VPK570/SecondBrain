import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { CalendarRevokedError, getCalendarClient, listCalendars } from "@/lib/google-calendar";

/** GET /api/google-calendar/calendars → { calendars: [{ id, name, primary }] } */
export async function GET() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  let calendar;
  try {
    calendar = await getCalendarClient(user.id);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
  if (!calendar) return NextResponse.json({ error: "calendar_not_connected" }, { status: 400 });

  try {
    return NextResponse.json({ calendars: await listCalendars(user.id, calendar) });
  } catch (e) {
    if (e instanceof CalendarRevokedError) {
      return NextResponse.json({ error: "calendar_revoked" }, { status: 409 });
    }
    // Connections made before the calendar-list scope was added get 403 here.
    const status = (e as { code?: number; response?: { status?: number } })?.response?.status;
    if (status === 403) return NextResponse.json({ error: "needs_reconnect" }, { status: 403 });
    return NextResponse.json({ error: "calendar_fetch_failed" }, { status: 502 });
  }
}
