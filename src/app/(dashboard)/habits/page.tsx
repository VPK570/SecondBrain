import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { HabitsClient } from "@/components/HabitsClient";

export default async function HabitsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
  const cutoff = sixMonthsAgo.toISOString().split("T")[0];

  const [{ data: habits }, { data: logs }] = await Promise.all([
    supabase.from("habits").select("id, name, icon, frequency, target_count, created_at").eq("user_id", user.id).order("created_at", { ascending: false }),
    supabase.from("habit_logs").select("id, habit_id, user_id, logged_date, count, notes").eq("user_id", user.id).gte("logged_date", cutoff).order("logged_date", { ascending: false }),
  ]);

  return (
    <HabitsClient
      userId={user.id}
      initialHabits={habits ?? []}
      initialLogs={logs ?? []}
    />
  );
}
