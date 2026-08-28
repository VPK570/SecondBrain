import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DashboardClient } from "@/components/DashboardClient";
import { buildWeeklyDayCounts } from "@/lib/weeklyCounts";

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

  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const weekLater = new Date(today);
  weekLater.setDate(weekLater.getDate() + 7);

  const [
    { count: projectsCount },
    { data: inboxDumps },
    { data: completedTasks },
    { data: overdueTasks },
    { data: todayTasks },
    { data: upcomingTasks },
    { count: doneTodayCount },
  ] = await Promise.all([
    supabase.from("projects").select("*", { count: "exact", head: true }).eq("user_id", user.id).eq("status", "active"),
    supabase.from("inbox_dumps").select("id, raw_text, created_at").eq("user_id", user.id).order("created_at", { ascending: false }).limit(5),
    supabase.from("tasks").select("created_at").eq("user_id", user.id).eq("status", "done").gte("created_at", monday.toISOString()),
    // Overdue: due < today AND not done
    supabase
      .from("tasks")
      .select("id, title, status, priority, due_date, project_id, projects!left(id, title)")
      .eq("user_id", user.id)
      .neq("status", "done")
      .lt("due_date", today.toISOString())
      .order("due_date", { ascending: true }),
    // Today: due = today OR no due date
    supabase
      .from("tasks")
      .select("id, title, status, priority, due_date, project_id, projects!left(id, title)")
      .eq("user_id", user.id)
      .neq("status", "done")
      .or(`due_date.eq.${todayStr},due_date.is.null`)
      .order("created_at", { ascending: false })
      .limit(10),
    // Upcoming: due > today AND due <= 7 days
    supabase
      .from("tasks")
      .select("id, title, status, priority, due_date, project_id, projects!left(id, title)")
      .eq("user_id", user.id)
      .neq("status", "done")
      .gt("due_date", today.toISOString())
      .lte("due_date", weekLater.toISOString())
      .order("due_date", { ascending: true }),
    // Done today count
    supabase
      .from("tasks")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("status", "done")
      .gte("updated_at", today.toISOString()),
  ]);

  const weeklyData = buildWeeklyDayCounts(completedTasks ?? []);

  return (
    <DashboardClient
      overdueTasks={overdueTasks ?? []}
      todayTasks={todayTasks ?? []}
      upcomingTasks={upcomingTasks ?? []}
      doneTodayCount={doneTodayCount ?? 0}
      projectsCount={projectsCount ?? 0}
      inboxDumps={inboxDumps ?? []}
      weeklyData={weeklyData}
    />
  );
}
