import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { StudyClient } from "@/components/StudyClient";

export default async function StudyPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [
    { data: subjects },
    { data: topics },
    { data: sessions },
    { data: assessments },
    { data: assignments },
  ] = await Promise.all([
    supabase
      .from("subjects")
      .select("id, name, exam_date, color, created_at")
      .eq("user_id", user.id),
    supabase
      .from("topics")
      .select("id, subject_id, name, parent_id, confidence, last_studied_at, created_at")
      .eq("user_id", user.id),
    supabase
      .from("study_sessions")
      .select("id, subject_id, duration_minutes, notes, date, created_at")
      .eq("user_id", user.id),
    supabase
      .from("assessments")
      .select("id, subject_id, title, type, date, max_marks, obtained_marks, notes, created_at")
      .eq("user_id", user.id),
    supabase
      .from("assignments")
      .select("id, subject_id, title, due_date, status, priority, created_at")
      .eq("user_id", user.id),
  ]);

  return (
    <StudyClient
      userId={user.id}
      initialSubjects={subjects ?? []}
      initialTopics={topics ?? []}
      initialSessions={sessions ?? []}
      initialAssessments={assessments ?? []}
      initialAssignments={assignments ?? []}
    />
  );
}
