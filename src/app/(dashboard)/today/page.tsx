import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { TodayClient } from "@/components/TodayClient";

export default async function TodayPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [
    { data: tasks },
    { data: habits },
    { data: logs },
  ] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, project_id, status, priority, due_date, scheduled_for, completed_at, snoozed_until, content, checklist, estimated_minutes, google_calendar_event_id, projects!left(id, title)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("habits")
      .select("id, name, icon, frequency, target_count, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("habit_logs")
      .select("id, habit_id, user_id, logged_date, count, notes")
      .eq("user_id", user.id)
      .gte("logged_date", new Date(Date.now() - 7 * 86400000).toISOString().split("T")[0])
      .order("logged_date", { ascending: false }),
  ]);

  const userName =
    user.user_metadata?.full_name?.split(" ")[0] ??
    user.user_metadata?.name?.split(" ")[0] ??
    user.email?.split("@")[0] ??
    "there";

  return (
    <TodayClient
      userId={user.id}
      userName={userName}
      initialTasks={tasks ?? []}
      initialHabits={habits ?? []}
      initialLogs={logs ?? []}
    />
  );
}
