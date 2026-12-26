"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  Check,
  CircleCheck,
  Folder,
  Pencil,
  PlayCircle,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { runMutation } from "@/lib/mutate";
import { updateTask } from "@/lib/taskActions";
import { LoadState } from "@/components/retro";
import { useProjects, useTasks, type Project, type Task } from "@/lib/queries";
import { useUser } from "@/lib/session";
import { formatDue } from "@/lib/formatDue";
import { dueDay } from "@/lib/dates";

type Tab = "projects" | "upcoming";

function projectTasks(tasks: Task[], projectId: string) {
  return tasks.filter((task) => task.project_id === projectId);
}

function statusLabel(status?: string) {
  if (status === "paused") return { label: "Paused", className: "bg-surface-container-highest text-on-surface-variant" };
  if (status === "completed") return { label: "Done", className: "bg-primary-container/25 text-primary" };
  if (status === "archived") return { label: "Archived", className: "bg-surface-container-highest text-on-surface-variant" };
  return { label: "Active", className: "bg-primary-container/25 text-primary" };
}

export function ProjectsListClient() {
  const { id: userId } = useUser();
  const projectList = useProjects(userId);
  const taskList = useTasks(userId);
  const { projects } = projectList;
  const { tasks } = taskList;
  const ready = projectList.status === "ready" && taskList.status === "ready";
  const router = useRouter();
  const supabase = createClient();

  const [tab, setTab] = useState<Tab>("projects");
  const [editProject, setEditProject] = useState<Project | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editStatus, setEditStatus] = useState("");
  const [saving, setSaving] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [creating, setCreating] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);

  const upcoming = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const cutoff = new Date(today);
    cutoff.setDate(cutoff.getDate() + 14);
    return tasks
      .filter((task) => task.status !== "done" && task.due_date)
      .filter((task) => {
        const due = dueDay(task.due_date!);
        return due >= today && due <= cutoff;
      })
      .sort((a, b) => (a.due_date! < b.due_date! ? -1 : 1));
  }, [tasks]);

  function openEdit(project: Project) {
    setEditProject(project);
    setEditTitle(project.title);
    setEditStatus(project.status ?? "active");
  }

  async function saveEdit() {
    if (!editTitle.trim() || !editProject) return;
    setSaving(true);
    const target = editProject;
    const patch = { title: editTitle.trim(), status: editStatus };
    const res = await runMutation<Project[]>({
      key: `projects:${userId}`,
      optimistic: (list) => (list ?? []).map((p) => (p.id === target.id ? { ...p, ...patch } : p)),
      request: () => supabase.from("projects").update(patch).eq("id", target.id).select("id"),
      errorMsg: "Couldn't save project",
    });
    setSaving(false);
    if (res.ok) setEditProject(null);
  }

  async function createProject(event: React.FormEvent) {
    event.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    const res = await runMutation<Project[], Project>({
      request: () => supabase.from("projects").insert({ title: newTitle.trim(), user_id: userId }).select().single(),
      revalidateKeys: [`projects:${userId}`],
      errorMsg: "Couldn't create project",
    });
    setCreating(false);
    if (res.ok && res.data) {
      setNewTitle("");
      setCreateOpen(false);
      router.push(`/project?id=${res.data.id}`);
    }
  }

  async function confirmDelete() {
    if (!deleteConfirm) return;
    setDeleting(true);
    const target = deleteConfirm;
    const res = await runMutation<Project[]>({
      key: `projects:${userId}`,
      optimistic: (list) => (list ?? []).filter((p) => p.id !== target.id),
      request: () => supabase.from("projects").delete().eq("id", target.id).select("id"),
      revalidateKeys: [`tasks:${userId}`],
      successMsg: "Project deleted",
      errorMsg: "Couldn't delete project",
    });
    setDeleting(false);
    if (res.ok) setDeleteConfirm(null);
  }

  async function toggleTask(task: Task) {
    await updateTask(userId, task, { status: task.status === "done" ? "todo" : "done" });
  }

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[720px] flex-col gap-lg px-gutter pb-lg pt-md md:px-margin-desktop">
      <section className="flex flex-col gap-md pt-2">
        <div className="flex items-center justify-between">
          <h1 className="font-headline-lg-mobile text-headline-lg-mobile font-semibold tracking-tight text-on-surface">
            Plans
          </h1>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="flex items-center gap-1.5 rounded-xl bg-primary-container px-3 py-2 text-on-primary-container shadow-sm transition-all active:scale-95 hover:bg-primary"
          >
            <Plus className="h-[18px] w-[18px]" />
            <span className="font-label-md text-label-md font-medium">New Project</span>
          </button>
        </div>

        <div className="flex rounded-xl bg-surface-container-low p-1 shadow-inner" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "projects"}
            onClick={() => setTab("projects")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 transition-all ${
              tab === "projects"
                ? "bg-surface-container-high text-primary shadow-sm"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <Folder className="h-[18px] w-[18px]" />
            <span className="font-headline-sm text-headline-sm">Projects{ready && ` (${projects.length})`}</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "upcoming"}
            onClick={() => setTab("upcoming")}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 transition-all ${
              tab === "upcoming"
                ? "bg-surface-container-high text-primary shadow-sm"
                : "text-on-surface-variant hover:text-on-surface"
            }`}
          >
            <CalendarDays className="h-[18px] w-[18px]" />
            <span className="font-headline-sm text-headline-sm">Upcoming{ready && ` (${upcoming.length})`}</span>
          </button>
        </div>
      </section>

      <LoadState of={[projectList, taskList]}>
      {tab === "projects" ? (
        <section className="flex flex-col gap-md">
          {projects.length === 0 ? (
            <div className="flex flex-col items-center gap-sm rounded-xl bg-surface-container p-lg text-center">
              <Folder className="h-12 w-12 text-muted-foreground/30" />
              <p className="font-body-md text-body-md text-on-surface-variant">
                No projects yet. Start one to give your tasks a home.
              </p>
            </div>
          ) : (
            projects.map((project) => {
              const related = projectTasks(tasks, project.id);
              const done = related.filter((task) => task.status === "done").length;
              const total = related.length;
              const progress = total === 0 ? 0 : Math.round((done / total) * 100);
              const next = related.find((task) => task.status !== "done");
              const dueDates = related
                .map((task) => task.due_date)
                .filter((date): date is string => Boolean(date))
                .sort();
              const status = statusLabel(project.status);
              return (
                <article
                  key={project.id}
                  className="flex cursor-pointer flex-col gap-3 rounded-xl bg-surface-container p-md shadow-md transition-colors hover:bg-surface-container-high"
                  onClick={() => router.push(`/project?id=${project.id}`)}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-col">
                      <div className="mb-1 flex items-center gap-2">
                        <span className={`rounded-full px-2 py-0.5 font-label-sm text-label-sm font-medium ${status.className}`}>
                          {status.label}
                        </span>
                        <span className="font-label-sm text-label-sm text-on-surface-variant">
                          {dueDates[0] ? `Due ${formatDue(dueDates[0]).text}` : "No deadline"}
                        </span>
                      </div>
                      <h2 className="truncate font-headline-md text-headline-md font-medium text-on-surface">
                        {project.title}
                      </h2>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        aria-label={`Edit ${project.title}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          openEdit(project);
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${project.title}`}
                        onClick={(event) => {
                          event.stopPropagation();
                          setDeleteConfirm(project);
                        }}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-error"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-highest">
                    <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${progress}%` }} />
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-lg bg-surface-container-low p-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <PlayCircle className="h-5 w-5 shrink-0 text-secondary" />
                      <div className="flex min-w-0 flex-col">
                        <span className="text-label-sm font-label-sm uppercase tracking-wide text-on-surface-variant">
                          Next Action
                        </span>
                        <span className="truncate font-body-md text-body-md text-on-surface">
                          {next?.title ?? "All tasks complete"}
                        </span>
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 shrink-0 text-on-surface-variant" />
                  </div>

                  <div className="flex items-center gap-1.5 pt-1 font-label-md text-label-md text-on-surface-variant">
                    <CircleCheck className="h-4 w-4 text-primary" />
                    <span>{total - done} task{total - done === 1 ? "" : "s"} remaining</span>
                    <span className="ml-auto">{progress}%</span>
                  </div>
                </article>
              );
            })
          )}
        </section>
      ) : (
        <section className="flex flex-col gap-2 rounded-xl bg-surface-container-low p-2">
          {upcoming.length === 0 ? (
            <p className="p-md text-center font-body-md text-body-md text-on-surface-variant">
              Nothing scheduled in the next two weeks.
            </p>
          ) : (
            upcoming.map((task) => {
              const due = formatDue(task.due_date);
              const project = projects.find((entry) => entry.id === task.project_id);
              return (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-3 rounded-lg bg-surface-container p-3 transition-colors hover:bg-surface-container-high"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <button
                      type="button"
                      aria-label={`Complete ${task.title}`}
                      onClick={() => toggleTask(task)}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-surface-container-lowest text-transparent transition-all hover:bg-surface-container-highest hover:text-primary"
                    >
                      <Check className="h-4 w-4" />
                    </button>
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate font-body-md text-body-md font-medium text-on-surface">
                        {task.title}
                      </span>
                      <div className="mt-0.5 flex items-center gap-2">
                        <span className={`font-label-sm text-label-sm font-medium ${due.overdue ? "text-error" : "text-secondary"}`}>
                          {due.text}
                        </span>
                        {project && (
                          <span className="truncate font-label-sm text-label-sm text-on-surface-variant">
                            • {project.title}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="shrink-0 rounded bg-surface-container-highest px-2 py-0.5 font-label-sm text-label-sm text-on-surface-variant">
                    {task.priority ?? "normal"}
                  </span>
                </div>
              );
            })
          )}
        </section>
      )}
      </LoadState>

      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-md">
          <div className="absolute inset-0 bg-background/70 backdrop-blur-sm" onClick={() => setCreateOpen(false)} />
          <div className="relative w-full max-w-sm rounded-xl border border-outline-variant bg-surface-container-low p-lg shadow-cmdk animate-scale-in">
            <div className="mb-md flex items-center justify-between">
              <h3 className="font-headline-md text-headline-md text-on-surface">New Project</h3>
              <button type="button" onClick={() => setCreateOpen(false)} aria-label="Close" className="text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={createProject}>
              <input
                autoFocus
                value={newTitle}
                onChange={(event) => setNewTitle(event.target.value)}
                placeholder="Project name"
                className="mb-md w-full rounded-lg border border-outline-variant bg-surface px-sm py-sm font-body-md text-body-md text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              />
              <div className="flex justify-end gap-sm">
                <button type="button" onClick={() => setCreateOpen(false)} className="rounded border border-outline-variant px-sm py-xs font-label-md text-label-md text-muted-foreground hover:text-foreground">
                  Cancel
                </button>
                <button type="submit" disabled={!newTitle.trim() || creating} className="rounded bg-primary-container px-sm py-xs font-label-md text-label-md text-on-primary-container transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50">
                  {creating ? "Creating..." : "Create"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-md">
          <div className="absolute inset-0 bg-background/70 backdrop-blur-sm" onClick={() => setEditProject(null)} />
          <div className="relative w-full max-w-sm rounded-xl border border-outline-variant bg-surface-container-low p-lg shadow-cmdk animate-scale-in">
            <div className="mb-md flex items-center justify-between">
              <h3 className="font-headline-md text-headline-md text-on-surface">Edit Project</h3>
              <button type="button" onClick={() => setEditProject(null)} aria-label="Close" className="text-muted-foreground hover:text-foreground">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-md">
              <div>
                <label className="mb-xs block font-label-md text-label-md text-muted-foreground">Title</label>
                <input
                  autoFocus
                  value={editTitle}
                  onChange={(event) => setEditTitle(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") saveEdit();
                  }}
                  className="w-full rounded-lg border border-outline-variant bg-surface px-sm py-sm font-body-md text-body-md text-foreground focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-xs block font-label-md text-label-md text-muted-foreground">Status</label>
                <select
                  value={editStatus}
                  onChange={(event) => setEditStatus(event.target.value)}
                  className="w-full rounded-lg border border-outline-variant bg-surface px-sm py-sm font-body-md text-body-md text-foreground focus:border-primary focus:outline-none"
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="completed">Completed</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>
            <div className="mt-lg flex justify-end gap-sm">
              <button type="button" onClick={() => setEditProject(null)} className="rounded border border-outline-variant px-sm py-xs font-label-md text-label-md text-muted-foreground hover:text-foreground">
                Cancel
              </button>
              <button type="button" onClick={saveEdit} disabled={!editTitle.trim() || saving} className="rounded bg-primary-container px-sm py-xs font-label-md text-label-md text-on-primary-container transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50">
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-md">
          <div className="absolute inset-0 bg-background/70 backdrop-blur-sm" onClick={() => setDeleteConfirm(null)} />
          <div className="relative w-full max-w-sm rounded-xl border border-outline-variant bg-surface-container-low p-lg shadow-cmdk animate-scale-in">
            <h3 className="font-title-lg text-title-lg mb-sm">Delete Project?</h3>
            <p className="mb-lg text-body-md text-muted-foreground">
              &quot;{deleteConfirm.title}&quot; and all its tasks will be permanently removed.
            </p>
            <div className="flex justify-end gap-sm">
              <button type="button" onClick={() => setDeleteConfirm(null)} className="rounded border border-outline-variant px-sm py-xs font-label-md text-label-md text-muted-foreground hover:text-foreground">
                Cancel
              </button>
              <button type="button" onClick={confirmDelete} disabled={deleting} className="rounded bg-destructive px-sm py-xs font-label-md text-label-md text-on-destructive transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50">
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
