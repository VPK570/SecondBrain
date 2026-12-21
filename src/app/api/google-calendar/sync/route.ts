import { NextResponse, type NextRequest } from "next/server";
import { getCalendarClient, isInvalidGrant, markCalendarRevoked } from "@/lib/google-calendar";
import { createClient } from "@/lib/supabase/server";

interface SyncPayload {
  taskId: string;
  title: string;
  dueDate: string;
  status: string;
  eventId?: string | null;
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
  const { taskId, title, dueDate, status, eventId } = body;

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

  const isAllDay = !dueDate.includes("T");

  const eventBody = isAllDay
    ? {
        summary: `[SB] ${title}`,
        start: { date: dueDate.slice(0, 10) },
        end: { date: dueDate.slice(0, 10) },
        reminders: { useDefault: false, overrides: [{ method: "popup" as const, minutes: 0 }] },
      }
    : {
        summary: `[SB] ${title}`,
        start: { dateTime: dueDate, timeZone: "UTC" },
        end: {
          dateTime: new Date(new Date(dueDate).getTime() + 60 * 60 * 1000).toISOString(),
          timeZone: "UTC",
        },
        reminders: { useDefault: false, overrides: [{ method: "popup" as const, minutes: 30 }] },
      };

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
