"use client";

import { runMutation } from "@/lib/mutate";
import { add, edit } from "@/lib/offline/changes";
import { newClientId } from "@/lib/offline/queue";
import type { Project } from "@/lib/queries";
import { createClient } from "@/lib/supabase/client";

const supabase = createClient();

const keyOf = (userId: string) => `projects:${userId}`;

export type ProjectStatus = "active" | "paused" | "completed" | "archived";

export const PROJECT_STATUS: { value: ProjectStatus; label: string }[] = [
  { value: "active", label: "Active" },
  { value: "paused", label: "Paused" },
  { value: "completed", label: "Done" },
  { value: "archived", label: "Put away" },
];

export const statusOf = (project: Pick<Project, "status">) => (project.status as ProjectStatus | undefined) ?? "active";
export const statusLabel = (project: Pick<Project, "status">) =>
  PROJECT_STATUS.find((option) => option.value === statusOf(project))?.label ?? "Active";

export async function createProject(userId: string, title: string): Promise<Project | null> {
  const id = newClientId();
  const res = await runMutation<Project[], Project>({
    request: () => supabase.from("projects").insert({ id, title, user_id: userId }).select().single(),
    offline: [add(userId, "projects", id, { title })],
    revalidateKeys: [keyOf(userId)],
    errorMsg: "Couldn't create project",
  });
  if (!res.ok) return null;
  return res.waits ? { id, title } : res.data;
}

export async function updateProject(
  userId: string,
  project: Pick<Project, "id">,
  patch: Partial<Pick<Project, "title" | "status" | "notes">>
): Promise<boolean> {
  const res = await runMutation<Project[]>({
    key: keyOf(userId),
    optimistic: (list) => (list ?? []).map((row) => (row.id === project.id ? { ...row, ...patch } : row)),
    request: () => supabase.from("projects").update(patch).eq("id", project.id).select("id"),
    offline: [edit(userId, "projects", project.id, patch)],
    // Task rows show the project's name.
    revalidateKeys: "title" in patch ? [`tasks:${userId}`] : [],
    errorMsg: "notes" in patch ? "Couldn't save the project's notes" : "Couldn't save project",
  });
  return res.ok;
}

/**
 * The database keeps the project's tasks and takes the project off them
 * (`on delete set null` in migration 001). It leaves the screen only once it is
 * gone, because the project's own page would close under the question.
 */
export async function deleteProject(userId: string, project: Pick<Project, "id">): Promise<boolean> {
  const res = await runMutation({
    request: () => supabase.from("projects").delete().eq("id", project.id).select("id"),
    revalidateKeys: [keyOf(userId), `tasks:${userId}`],
    successMsg: "Project deleted. Its tasks are still here.",
    errorMsg: "Couldn't delete project",
  });
  return res.ok;
}
