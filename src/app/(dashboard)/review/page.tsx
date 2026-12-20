import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ReviewClient } from "@/components/ReviewClient";
import type { Task } from "@/lib/queries";

export default async function ReviewPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: items } = await supabase
    .from("tasks")
    .select("*, projects!left(id, title)")
    .eq("user_id", user.id)
    .eq("is_unsure", true)
    .neq("status", "done")
    .order("created_at", { ascending: false });

  return <ReviewClient userId={user.id} items={(items ?? []) as Task[]} />;
}
