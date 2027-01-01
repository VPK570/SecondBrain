import { tasksCsv } from "@/lib/csv";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

// Tables scoped by user_id. RLS also restricts every query to the caller.
const USER_TABLES = [
  "projects",
  "tasks",
  "inbox_items",
  "habits",
  "habit_logs",
  "subjects",
  "topics",
  "study_sessions",
  "assessments",
  "assignments",
  "user_settings",
  "notes",
  "focus_sessions",
] as const;

const PAGE = 1000;

export async function GET(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const csv = new URL(request.url).searchParams.get("format") === "csv";
  const tables: Record<string, unknown[]> = {};
  for (const table of USER_TABLES) {
    if (csv && table !== "tasks" && table !== "projects") continue;
    const rows: unknown[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from(table)
        .select("*")
        .eq("user_id", user.id)
        .range(from, from + PAGE - 1);
      // The table's migration hasn't been run, so there is nothing in it to export.
      if (error?.code === "PGRST205" || error?.code === "42P01") break;
      if (error) {
        return NextResponse.json({ error: `${table}: ${error.message}` }, { status: 500 });
      }
      rows.push(...(data ?? []));
      if (!data || data.length < PAGE) break;
    }
    tables[table] = rows;
  }

  if (csv) {
    const body = tasksCsv(
      tables.tasks as Parameters<typeof tasksCsv>[0],
      tables.projects as Parameters<typeof tasksCsv>[1]
    );
    return new NextResponse(body, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="tasks.csv"',
        "Cache-Control": "no-store",
      },
    });
  }

  // session_topics has no user_id; RLS scopes it via study_sessions.
  const sessionIds = (tables.study_sessions as { id: string }[]).map((s) => s.id);
  tables.session_topics = [];
  for (let i = 0; i < sessionIds.length; i += 200) {
    const { data, error } = await supabase
      .from("session_topics")
      .select("*")
      .in("session_id", sessionIds.slice(i, i + 200));
    if (error) return NextResponse.json({ error: `session_topics: ${error.message}` }, { status: 500 });
    tables.session_topics.push(...(data ?? []));
  }

  const exportedAt = new Date().toISOString();
  const body = JSON.stringify({ version: 1, exported_at: exportedAt, user_id: user.id, tables }, null, 2);
  return new NextResponse(body, {
    headers: {
      "Content-Type": "application/json",
      "Content-Disposition": `attachment; filename="second-brain-${exportedAt.slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
