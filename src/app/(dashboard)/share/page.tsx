import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ShareClient } from "./ShareClient";
import { buildShareBody } from "@/lib/shareBody";

export const dynamic = "force-dynamic";

export default async function SharePage({
  searchParams,
}: {
  searchParams: { title?: string; text?: string; url?: string };
}) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const body = buildShareBody(searchParams);
  return <ShareClient userId={user.id} body={body} />;
}
