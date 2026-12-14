import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { InboxClient } from "@/components/InboxClient";

export default async function InboxPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: items } = await supabase
    .from("inbox_items")
    .select("id, body, source, state, suggested_type, extracted_data, converted_task_id, created_at, processed_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);

  return <InboxClient userId={user.id} initialItems={items ?? []} />;
}
