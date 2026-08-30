import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ReviewClient } from "@/components/ReviewClient";

export default async function ReviewPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: items } = await supabase
    .from("tasks")
    .select("id, title, content, created_at")
    .eq("user_id", user.id)
    .eq("is_unsure", true)
    .neq("status", "done")
    .order("created_at", { ascending: false });

  return <ReviewClient userId={user.id} items={items ?? []} />;
}
