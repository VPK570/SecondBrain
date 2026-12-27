import { NextResponse, type NextRequest } from "next/server";
import { taskEvent } from "@/lib/calendarEvent";
import { getCalendarClient, isInvalidGrant, markCalendarRevoked } from "@/lib/google-calendar";
import { createClient } from "@/lib/supabase/server";

interface SyncPayload {
  taskId: string;
  title: string;
  dueDate: string | null;
  status: string;
  eventId?: string | null;
  /** The task's estimate. */
  minutes?: number | null;
}

/** The app says every day that it is there. After this long it has probably been removed. */
const PHONE_GONE_MS = 14 * 24 * 60 * 60 * 1000;

/** Whether the Android app rings for tasks. False too before 021_phone_reminders.sql has been run. */
async function phoneReminds(supabase: Awaited<ReturnType<typeof createClient>>, userId: string): Promise<boolean> {
  const { data } = await supabase.from("user_settings").select("phone_seen_at").eq("user_id", userId).maybeSingle();
  return Boolean(data?.phone_seen_at) && Date.now() - Date.parse(data!.phone_seen_at) < PHONE_GONE_MS;
}

export async function POST(request: NextRequest) {
  try {
    return await sync(request);
  } catch (e) {
    // A revoked or expired Google grant: forget it so Settings offers "Connect" again.
    if (isInvalidGrant(e)) {
      const { data: { user } } = await (await createClient()).auth.getUser();
      if (user) await markCalendarRevoked(user.id).catch(() => undefined);
      return NextResponse.json({ error: "calendar_revoked" }, { status: 409 });
    }
    return NextResponse.json({ error: "calendar_sync_failed" }, { status: 502 });
  }
}

async function sync(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body: SyncPayload = await request.json();
  const { taskId, title, dueDate, status, eventId, minutes } = body;

  let calendar;
  try {
    calendar = await getCalendarClient(user.id);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
  if (!calendar) {
    return NextResponse.json({ error: "calendar_not_connected" }, { status: 400 });
  }

  // If task is done or has no due_date, delete existing event
  if (status === "done" || !dueDate) {
    if (eventId) {
      try {
        await calendar.events.delete({ calendarId: "primary", eventId });
      } catch {
        // event may already be deleted
      }
      await supabase.from("tasks").update({ google_calendar_event_id: null }).eq("id", taskId);
    }
    return NextResponse.json({ action: "deleted" });
  }

  const eventBody = taskEvent(title, dueDate, { minutes: Number(minutes), quiet: await phoneReminds(supabase, user.id) });

  if (eventId) {
    // Update existing event
    const updated = await calendar.events.patch({
      calendarId: "primary",
      eventId,
      requestBody: eventBody,
    });
    return NextResponse.json({ action: "updated", eventId: updated.data.id });
  }

  // Create new event
  const created = await calendar.events.insert({
    calendarId: "primary",
    requestBody: eventBody,
  });

  await supabase.from("tasks").update({ google_calendar_event_id: created.data.id }).eq("id", taskId);

  return NextResponse.json({ action: "created", eventId: created.data.id });
}
