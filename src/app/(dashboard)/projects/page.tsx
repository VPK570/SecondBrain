import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ProjectsListClient } from "@/components/ProjectsListClient";

export default async function ProjectsPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: projects } = await supabase
    .from("projects")
    .select("id, title, status, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false });

  return <ProjectsListClient userId={user.id} initialProjects={projects ?? []} />;
}
