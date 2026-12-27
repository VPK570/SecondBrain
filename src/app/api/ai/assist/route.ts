import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ASSIST_EVENT_DAYS, buildContext, isOver, normalizeAssist, validateAssist, type AssistRows } from "@/lib/ai/assist";
import { assistWithGemini } from "@/lib/ai/gemini";
import { localNowString } from "@/lib/ai/schema";
import type { CalendarItem } from "@/lib/calendarEvent";
import { listCalendarItems } from "@/lib/calendarServer";
import { describeDbError } from "@/lib/dbError";
import { getCalendarClient } from "@/lib/google-calendar";
import { dedupeEvents } from "@/lib/schedule";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT ?? 50);

const fail = (error: string, status: number, reason?: "off" | "quota" | "busy" | "failed") =>
  NextResponse.json({ error, reason }, { status });

/** The next two weeks, or null without a calendar. The rest of the plan works without it. */
async function loadEvents(supabase: SupabaseClient, userId: string, now: Date): Promise<CalendarItem[] | null> {
  try {
    const { data } = await supabase
      .from("user_settings")
      .select("google_calendar_connected, calendar_ids")
      .eq("user_id", userId)
      .maybeSingle();
    if (!data?.google_calendar_connected) return null;
    const google = await getCalendarClient(userId);
    if (!google) return null;
    const until = new Date(now.getTime() + ASSIST_EVENT_DAYS * 86_400_000);
    const ids: string[] = data.calendar_ids?.length ? data.calendar_ids : ["primary"];
    const { events } = await listCalendarItems(google, ids, now.toISOString(), until.toISOString());
    return events.filter((event) => !isOver(event, now));
  } catch {
    return null;
  }
}

/**
 * POST { text, tzOffsetMinutes, localNow } → { plan, usage }
 * Turns a request the device couldn't read into a plan. Changes nothing itself:
 * the browser shows the plan, asks where it has to, and carries it out.
 */
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return fail("unauthorized", 401);

  const input = validateAssist(await request.json().catch(() => null));
  if ("error" in input) return fail(input.error, input.status);
  if (!process.env.GEMINI_API_KEY) return fail("AI isn't set up on this server", 503, "off");

  const { data: used, error: quotaError } = await supabase.rpc("consume_ai_quota", { p_limit: DAILY_LIMIT });
  if (quotaError) return fail(`Usage check failed: ${describeDbError(quotaError)}`, 500, "failed");
  if (used === -1) return fail(`Daily AI limit of ${DAILY_LIMIT} reached`, 429, "quota");

  const now = new Date();
  const mine = (table: string, columns: string) => supabase.from(table).select(columns).eq("user_id", user.id);
  const [tasks, projects, habits, notes, events] = await Promise.all([
    mine("tasks", "id, title, due_date, scheduled_for, priority, project_id, estimated_minutes, google_calendar_event_id")
      .neq("status", "done")
      .order("due_date", { ascending: true, nullsFirst: false })
      .limit(500),
    mine("projects", "id, title").neq("status", "archived").limit(100),
    // Every column, because archived_at may not exist yet.
    mine("habits", "*").limit(100),
    mine("notes", "id, title").neq("title", "").order("updated_at", { ascending: false }).limit(300),
    loadEvents(supabase, user.id, now),
  ]);
  // Without the tasks the model would say that there are none.
  if (tasks.error) return fail(describeDbError(tasks.error), 502, "failed");

  const taskRows = tasks.data as unknown as (AssistRows["tasks"][number] & { google_calendar_event_id: string | null })[];
  const synced = taskRows.map((task) => task.google_calendar_event_id).filter((id): id is string => Boolean(id));
  const rows: AssistRows = {
    tasks: taskRows,
    projects: (projects.data ?? []) as unknown as AssistRows["projects"],
    habits: ((habits.data ?? []) as unknown as { id: string; name: string; archived_at?: string | null }[]).filter((habit) => !habit.archived_at),
    notes: (notes.data ?? []) as unknown as AssistRows["notes"],
    events: events ? dedupeEvents(events, synced) : [],
  };
  const context = buildContext(input.text, rows, { now, tzOffsetMinutes: input.tzOffsetMinutes, canEvent: events !== null });

  try {
    const raw = await assistWithGemini({ text: input.text, localNow: input.localNow ?? localNowString(now, input.tzOffsetMinutes), context });
    return NextResponse.json({ plan: normalizeAssist(raw, { request: input, context }), usage: { used, limit: DAILY_LIMIT } });
  } catch (e) {
    // What Google says about a failure is for the log, not for the person.
    console.error("assist failed:", e instanceof Error ? e.message : e);
    const { status } = e as { status?: number };
    if (status === 429 || status === 503) return fail("The AI is very busy right now", 503, "busy");
    return fail("The AI couldn't answer just now", 502, "failed");
  }
}
