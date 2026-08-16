import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DashboardClient } from "@/components/DashboardClient";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Get start of this week (Monday)
  const now = new Date();
  const dayOfWeek = now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
  monday.setHours(0, 0, 0, 0);

  const [{ count: tasksCount }, { count: projectsCount }, { data: inboxDumps }, { data: completedTasks }] = await Promise.all([
    supabase.from("tasks").select("*", { count: "exact", head: true }).eq("user_id", user.id).neq("status", "done"),
    supabase.from("projects").select("*", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "active"),
    supabase.from("inbox_dumps").select("id, raw_text, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(5),
    supabase.from("tasks").select("created_at").eq("user_id", user.id).eq("status", "done").gte("created_at", monday.toISOString()),
  ]);

  // Build weekly data: count tasks per day (Mon=0..Sun=6)
  function buildWeeklyDayCounts(tasks: { created_at: string }[]): number[] {
    const counts = [0, 0, 0, 0, 0, 0, 0];
    for (const t of tasks ?? []) {
      const d = new Date(t.created_at);
      const day = d.getDay();
      const index = day === 0 ? 6 : day - 1;
      counts[index]++;
    }
    return counts;
  }

  const weeklyData = buildWeeklyDayCounts(completedTasks ?? []);

  return (
    <DashboardClient
      tasksCount={tasksCount ?? 0}
      projectsCount={projectsCount ?? 0}
      inboxDumps={inboxDumps ?? []}
      weeklyData={weeklyData}
    />
  );
}
