import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { TasksListClient } from "@/components/TasksListClient";

export default async function TasksPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: tasks } = await supabase
    .from("tasks")
    .select("id, title, status, priority, due_date, scheduled_for, completed_at, snoozed_until, project_id, content, checklist, estimated_minutes, is_unsure, projects!left(id, title)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  const { data: projects } = await supabase
    .from("projects")
    .select("id, title")
    .eq("user_id", user.id)
    .order("title");

  return (
    <TasksListClient
      userId={user.id}
      initialTasks={tasks ?? []}
      initialProjects={projects ?? []}
    />
  );
}
