import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DashboardClient } from "@/components/DashboardClient";

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  // ponytail: one tasks fetch feeds the whole dashboard via the client cache;
  // the 7 prior queries are now derived client-side from this array.
  const [
    { data: tasks },
    { data: projects },
    { data: inboxDumps },
  ] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, status, priority, due_date, project_id, content, is_unsure, created_at, updated_at, projects!left(id, title)")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("projects")
      .select("id, title, status")
      .eq("user_id", user.id)
      .order("title"),
    supabase
      .from("inbox_dumps")
      .select("id, raw_text, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(5),
  ]);

  return (
    <DashboardClient
      userId={user.id}
      initialTasks={tasks ?? []}
      initialProjects={projects ?? []}
      initialInboxDumps={inboxDumps ?? []}
    />
  );
}
