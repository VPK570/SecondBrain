import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AnalyticsClient } from "@/components/AnalyticsClient";

export default async function AnalyticsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [
    { data: tasks },
    { data: projects },
    { data: dumps },
  ] = await Promise.all([
    supabase.from("tasks").select("id, status, created_at").eq("user_id", user.id),
    supabase.from("projects").select("id").eq("user_id", user.id),
    supabase.from("inbox_dumps").select("id").eq("user_id", user.id),
  ]);

  return (
    <AnalyticsClient
      userId={user.id}
      initialTasks={tasks ?? []}
      initialProjects={projects ?? []}
      initialDumps={dumps ?? []}
    />
  );
}
