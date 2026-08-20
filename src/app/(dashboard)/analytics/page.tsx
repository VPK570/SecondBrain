import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AnalyticsClient } from "@/components/AnalyticsClient";
import { buildWeeklyDayCounts } from "@/lib/weeklyCounts";

export default async function AnalyticsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // Get start of this week (Monday)
  const now = new Date();
  const dayOfWeek = now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
  monday.setHours(0, 0, 0, 0);

  const [{ count: completedCount }, { count: activeCount }, { count: projectsCount }, { count: dumpsCount }, { data: completedTasks }, { data: activeTasks }] = await Promise.all([
    supabase.from("tasks").select("*", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "done"),
    supabase.from("tasks").select("*", { count: "exact", head: true }).eq("user_id", user.id).neq("status", "done"),
    supabase.from("projects").select("*", { count: "exact", head: true }).eq("user_id", user.id),
    supabase.from("inbox_dumps").select("*", { count: "exact", head: true }).eq("user_id", user.id),
    supabase.from("tasks").select("created_at").eq("user_id", user.id).eq("status", "done").gte("created_at", monday.toISOString()),
    supabase.from("tasks").select("created_at").eq("user_id", user.id).neq("status", "done").gte("created_at", monday.toISOString()),
  ]);

  return (
    <AnalyticsClient
      completedCount={completedCount ?? 0}
      activeCount={activeCount ?? 0}
      projectsCount={projectsCount ?? 0}
      dumpsCount={dumpsCount ?? 0}
      weeklyCompleted={buildWeeklyDayCounts(completedTasks ?? [])}
      weeklyActive={buildWeeklyDayCounts(activeTasks ?? [])}
    />
  );
}
