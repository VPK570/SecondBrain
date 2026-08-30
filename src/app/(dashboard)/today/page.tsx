import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { TodayClient } from "@/components/TodayClient";

export default async function TodayPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: tasks } = await supabase
    .from("tasks")
    .select("id, title, project_id, status, due_date, projects!left(id, title)")
    .eq("user_id", user.id)
    .neq("status", "done")
    .order("created_at", { ascending: false });

  return <TodayClient userId={user.id} initialTasks={tasks ?? []} />;
}
