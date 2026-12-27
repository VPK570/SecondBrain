import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCalendarClient, saveRefreshToken } from "@/lib/google-calendar";

export async function POST() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  // Delete all synced events from Google Calendar
  const calendar = await getCalendarClient(user.id).catch(() => null);
  if (calendar) {
    const { data: tasks } = await supabase
      .from("tasks")
      .select("google_calendar_event_id")
      .eq("user_id", user.id)
      .not("google_calendar_event_id", "is", null);

    if (tasks) {
      for (const task of tasks) {
        try {
          await calendar.events.delete({
            calendarId: "primary",
            eventId: task.google_calendar_event_id!,
          });
        } catch {
          // ignore — event may already be gone
        }
      }
    }
  }

  // Clear tokens and event IDs
  try {
    await saveRefreshToken(user.id, null);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
  const { error } = await supabase.from("user_settings").update({
    google_calendar_connected: false,
    updated_at: new Date().toISOString(),
  }).eq("user_id", user.id);
  // Settings would go on saying "Connected".
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await supabase.from("tasks").update({ google_calendar_event_id: null }).eq("user_id", user.id);

  return NextResponse.json({ ok: true });
}
