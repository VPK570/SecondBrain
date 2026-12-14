import { redirect, notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ProjectClient } from "@/components/ProjectClient";

export default async function ProjectPage({ params }: { params: { id: string } }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: project } = await supabase
    .from("projects")
    .select("id, title, notes")
    .eq("id", params.id)
    .eq("user_id", user.id)
    .single();

  if (!project) notFound();

  const { data: tasks } = await supabase
    .from("tasks")
    .select("id, title, status, priority, due_date, scheduled_for, completed_at, snoozed_until, project_id, content, checklist, estimated_minutes, is_unsure")
    .eq("project_id", project.id)
    .order("created_at", { ascending: false });

  return <ProjectClient project={project} userId={user.id} initialTasks={tasks ?? []} />;
}
