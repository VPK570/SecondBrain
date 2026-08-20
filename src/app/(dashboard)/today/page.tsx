import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { TodayClient } from "@/components/TodayClient";

export default async function TodayPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  const { data: tasks } = await supabase
    .from("tasks")
    .select("id, title, project_id, status, due_date, projects!left(title)")
    .eq("user_id", user.id)
    .neq("status", "done")
    .order("created_at", { ascending: false });

  const todayTasks = (tasks ?? []).filter((t) => {
    if (!t.due_date) return false;
    return t.due_date.startsWith(todayStr);
  });

  // If no tasks due today, show all non-done tasks as fallback
  const displayTasks = todayTasks.length > 0 ? todayTasks : (tasks ?? []);

  return <TodayClient tasks={displayTasks} />;
}
