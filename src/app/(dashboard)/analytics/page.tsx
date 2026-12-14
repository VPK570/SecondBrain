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
    { data: inbox },
  ] = await Promise.all([
    supabase.from("tasks").select("id, status, created_at").eq("user_id", user.id),
    supabase.from("projects").select("id").eq("user_id", user.id),
    supabase.from("inbox_items").select("id, body, source, state, suggested_type, extracted_data, converted_task_id, created_at, processed_at").eq("user_id", user.id),
  ]);

  return (
    <AnalyticsClient
      userId={user.id}
      initialTasks={tasks ?? []}
      initialProjects={projects ?? []}
      initialInbox={inbox ?? []}
    />
  );
}
