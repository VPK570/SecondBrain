"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, MoreHorizontal, Calendar, ArrowRight, X, Pencil, Trash2 } from "lucide-react";
import { DragDropContext, Droppable, Draggable, type DropResult } from "@hello-pangea/dnd";
import { createClient } from "@/lib/supabase/client";
import { runMutation } from "@/lib/mutate";
import { createTask, updateTask, deleteTask, type TaskPatch } from "@/lib/taskActions";
import { formatDue } from "@/lib/formatDue";
import { isOverdue } from "@/lib/isOverdue";
import { getPriorityColor } from "@/lib/priorityColors";
import { TaskDetailSheet } from "@/components/shared/TaskDetailSheet";
import { StatusChip } from "@/components/shared/StatusChip";
import { OverdueDot } from "@/components/shared/OverdueDot";
import { ProjectNotes } from "@/components/ProjectNotes";
import { Empty, LoadState } from "@/components/retro";
import { useProjects, useProjectTasks, type Project, type Task } from "@/lib/queries";
import { useUser } from "@/lib/session";

type ViewMode = "kanban" | "list";

const statusLabels: Record<string, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  done: "Done",
};

/** One project, chosen by ?id= in the address. */
export function ProjectClient() {
  const { id: userId } = useUser();
  const id = useSearchParams().get("id");
  const list = useProjects(userId);
  const project = list.projects.find((p) => p.id === id);

  // A project made a moment ago isn't in the saved list yet, so look once more
  // before saying it doesn't exist.
  const [lookedFor, setLookedFor] = useState<string | null>(null);
  const looking = !project && list.status === "ready" && lookedFor !== id;
  const { mutate } = list;
  useEffect(() => {
    if (looking) void mutate().then(() => setLookedFor(id));
  }, [looking, mutate, id]);

  if (project) return <ProjectView key={project.id} project={project} userId={userId} />;
  return (
    <div className="mx-auto w-full max-w-[1200px] px-margin-mobile py-md md:px-margin-desktop">
      <LoadState of={[looking ? { ...list, status: "loading" } : list]}>
        <Empty>This project isn&apos;t here. It may have been deleted.</Empty>
      </LoadState>
    </div>
  );
}

function ProjectView({ project, userId }: { project: Project; userId: string }) {
  const [view, setView] = useState<ViewMode>("kanban");
  const [tab, setTab] = useState<"tasks" | "notes">("tasks");
  const taskList = useProjectTasks(userId, project.id);
  const { tasks } = taskList;
  const [openTask, setSelectedTask] = useState<Task | null>(null);
  // The row in the list may have been refreshed since it was tapped.
  const selectedTask = openTask && (tasks.find((t) => t.id === openTask.id) ?? openTask);
  const supabase = createClient();
  const router = useRouter();

  const [addOpen, setAddOpen] = useState(false);
  const [addStatus, setAddStatus] = useState("todo");
  const [addTitle, setAddTitle] = useState("");
  const [addDue, setAddDue] = useState("");
  const [adding, setAdding] = useState(false);

  const [editOpen, setEditOpen] = useState(false);
  const [editTitle, setEditTitle] = useState(project.title);
  const [editStatus, setEditStatus] = useState(project.status ?? "active");
  const [saving, setSaving] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const columns = ["todo", "in_progress", "done"].map((status) => ({
    id: status,
    title: statusLabels[status] ?? status,
    tasks: tasks.filter((t) => t.status === status),
  }));

  async function handleDragEnd(result: DropResult) {
    if (!result.destination) return;
    const { draggableId, destination } = result;
    const newStatus = destination.droppableId;
    const task = tasks.find((t) => t.id === draggableId);
    if (!task || task.status === newStatus) return;
    await updateTask(userId, task, { status: newStatus });
  }

  function openAddDialog(status: string) {
    setAddStatus(status);
    setAddTitle("");
    setAddDue("");
    setAddOpen(true);
  }

  async function submitAddTask() {
    if (!addTitle.trim()) return;
    setAdding(true);
    const created = await createTask(userId, {
      title: addTitle.trim(),
      status: addStatus,
      project_id: project.id,
      due_date: addDue || null,
    });
    setAdding(false);
    if (created) setAddOpen(false);
  }

  async function saveProjectEdit() {
    if (!editTitle.trim()) return;
    setSaving(true);
    const res = await runMutation({
      request: () =>
        supabase.from("projects").update({ title: editTitle.trim(), status: editStatus }).eq("id", project.id).select("id"),
      revalidateKeys: [`projects:${userId}`],
      errorMsg: "Couldn't save project",
    });
    setSaving(false);
    if (!res.ok) return;
    setEditOpen(false);
  }

  async function confirmDeleteProject() {
    setDeleting(true);
    const res = await runMutation({
      request: () => supabase.from("projects").delete().eq("id", project.id).select("id"),
      revalidateKeys: [`projects:${userId}`, `tasks:${userId}`],
      successMsg: "Project deleted",
      errorMsg: "Couldn't delete project",
    });
    setDeleting(false);
    if (res.ok) router.push("/projects");
  }

  return (
    <div className="w-full max-w-[1200px] mx-auto px-margin-mobile md:px-margin-desktop py-md">
      {/* Header */}
      <div className="flex items-center justify-between mb-lg">
        <div className="flex items-center gap-sm">
          <h2 className="font-headline-lg text-headline-lg text-foreground tracking-tight mb-xs">
            {project.title}
          </h2>
          <button onClick={() => { setEditTitle(project.title); setEditStatus(project.status ?? "active"); setEditOpen(true); }} className="text-muted-foreground hover:text-foreground opacity-0 group-hover:opacity-100 transition-opacity">
            <Pencil className="w-4 h-4" />
          </button>
          <button onClick={() => setDeleteConfirm(true)} className="text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
        <div className="flex items-center gap-sm">
          <div className="flex items-center bg-surface-container-low border border-outline-variant rounded p-xs">
            <button
              onClick={() => setTab("tasks")}
              className={`px-sm py-xs rounded text-label-md font-label-md transition-colors ${
                tab === "tasks"
                  ? "bg-secondary-container text-secondary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Tasks
            </button>
            <button
              onClick={() => setTab("notes")}
              className={`px-sm py-xs rounded text-label-md font-label-md transition-colors ${
                tab === "notes"
                  ? "bg-secondary-container text-secondary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Notes
            </button>
          </div>
          {tab === "tasks" && (
            <>
              <div className="flex items-center bg-surface-container-low border border-outline-variant rounded p-xs">
                <button
                  onClick={() => setView("kanban")}
                  className={`px-sm py-xs rounded text-label-md font-label-md transition-colors ${
                    view === "kanban"
                      ? "bg-secondary-container text-secondary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Kanban
                </button>
                <button
                  onClick={() => setView("list")}
                  className={`px-sm py-xs rounded text-label-md font-label-md transition-colors ${
                    view === "list"
                      ? "bg-secondary-container text-secondary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  List
                </button>
              </div>
              <button
                onClick={() => openAddDialog("todo")}
                className="flex items-center gap-xs px-sm py-xs rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98]"
              >
                <Plus className="w-4 h-4" />
                Add Task
              </button>
            </>
          )}
        </div>
      </div>

      {/* Tasks Tab */}
      {tab === "tasks" && (
        <LoadState of={[taskList]}>
          {/* Kanban View */}
          {view === "kanban" && (
            <DragDropContext onDragEnd={handleDragEnd}>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter">
                {columns.map((col) => (
                  <div key={col.id} className="flex flex-col">
                    <div className="flex items-center justify-between mb-sm px-xs">
                      <h3 className="font-headline-md text-headline-md text-foreground font-medium">
                        {col.title}
                      </h3>
                      <span className="font-mono text-mono text-muted-foreground text-[11px]">
                        {col.tasks.length}
                      </span>
                    </div>
                    <Droppable droppableId={col.id}>
                      {(provided) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.droppableProps}
                          className="flex flex-col gap-sm min-h-[200px]"
                        >
                          {col.tasks.map((task, index) => {
                            const overdue = isOverdue(task.due_date, task.status);
                            return (
                              <Draggable key={task.id} draggableId={task.id} index={index}>
                                {(provided) => (
                                  <div
                                    ref={provided.innerRef}
                                    {...provided.draggableProps}
                                    {...provided.dragHandleProps}
                                    onClick={() => setSelectedTask(task)}
                                    className="surface-1 rounded-lg p-md card-hover cursor-pointer group"
                                  >
                                    <div className="flex items-center justify-between mb-sm">
                                      <span
                                        className={`inline-flex items-center px-xs py-[2px] rounded border font-label-md text-[10px] ${
                                          getPriorityColor(task.priority ?? "low")
                                        }`}
                                      >
                                        {task.priority ?? "low"}
                                      </span>
                                      <button className="opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-foreground">
                                        <MoreHorizontal className="w-4 h-4" />
                                      </button>
                                    </div>
                                    <p className="font-body-md text-body-md text-foreground mb-sm">
                                      {task.title}
                                    </p>
                                    <div className="flex items-center gap-sm text-muted-foreground">
                                      {overdue && <OverdueDot />}
                                      <Calendar className="w-3 h-3" />
                                      <span className={`font-label-md text-label-md text-[11px] ${overdue ? "text-destructive" : ""}`}>
                                        {formatDue(task.due_date).text}
                                      </span>
                                    </div>
                                  </div>
                                )}
                              </Draggable>
                            );
                          })}
                          {provided.placeholder}
                          <button
                            onClick={() => openAddDialog(col.id)}
                            className="flex items-center justify-center gap-xs p-sm rounded border border-dashed border-outline-variant text-muted-foreground hover:text-foreground hover:border-outline transition-colors"
                          >
                            <Plus className="w-4 h-4" />
                            <span className="font-label-md text-label-md">Add Task</span>
                          </button>
                        </div>
                      )}
                    </Droppable>
                  </div>
                ))}
              </div>
            </DragDropContext>
          )}

          {/* List View */}
          {view === "list" && (
            <div className="surface-1 rounded-lg overflow-hidden">
              <div className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-md px-md py-sm border-b border-outline-variant bg-surface-container-low font-label-md text-label-md text-muted-foreground uppercase tracking-wider text-[10px]">
                <span>Task</span>
                <span>Status</span>
                <span>Priority</span>
                <span>Due</span>
                <span className="w-8" />
              </div>
              {tasks.map((task) => {
                const due = formatDue(task.due_date);
                const overdue = isOverdue(task.due_date, task.status);
                return (
                  <div
                    key={task.id}
                    onClick={() => setSelectedTask(task)}
                    className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-md px-md py-sm border-b border-outline-variant/50 hover:bg-surface-container-high transition-colors cursor-pointer items-center"
                  >
                    <div className="flex items-center gap-sm min-w-0">
                      {overdue && <OverdueDot />}
                      <span className="font-body-md text-body-md text-foreground truncate">
                        {task.title}
                      </span>
                    </div>
                    <StatusChip status={task.status as "todo" | "in_progress" | "done"} />
                    <span
                      className={`inline-flex items-center px-xs py-[2px] rounded border font-label-md text-[10px] ${
                        getPriorityColor(task.priority ?? "low")
                      }`}
                    >
                      {task.priority ?? "low"}
                    </span>
                    <span className={`font-mono text-mono text-[11px] whitespace-nowrap ${overdue ? "text-destructive" : "text-muted-foreground"}`}>
                      {due.text}
                    </span>
                    <button className="text-muted-foreground hover:text-foreground transition-colors">
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Task Detail Sheet */}
          {selectedTask && (
            <TaskDetailSheet
              open={true}
              onClose={() => setSelectedTask(null)}
              task={selectedTask}
              projectName={project.title}
              onUpdate={async (field, value) => {
                const updated = await updateTask(userId, selectedTask, { [field]: value } as TaskPatch);
                if (updated) setSelectedTask(updated);
              }}
              onDelete={async () => {
                if (await deleteTask(userId, selectedTask)) setSelectedTask(null);
              }}
            />
          )}
        </LoadState>
      )}

      {/* Notes Tab */}
      {tab === "notes" && (
        <ProjectNotes userId={userId} projectId={project.id} notes={project.notes} />
      )}

      {/* Add Task Dialog */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setAddOpen(false)} />
          <div className="relative w-full max-w-sm bg-surface-container-low border border-outline-variant rounded-xl p-lg shadow-cmdk animate-scale-in">
            <div className="flex items-center justify-between mb-md">
              <h3 className="font-headline-md text-headline-md text-foreground">New Task</h3>
              <button onClick={() => setAddOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-md">
              <div>
                <label className="font-label-md text-label-md text-muted-foreground block mb-xs">Title</label>
                <input
                  autoFocus
                  value={addTitle}
                  onChange={(e) => setAddTitle(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") submitAddTask(); }}
                  placeholder="Task title"
                  className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors"
                />
              </div>
              <div>
                <label className="font-label-md text-label-md text-muted-foreground block mb-xs flex items-center gap-xs">
                  <Calendar className="w-3 h-3" /> Due Date
                </label>
                <input
                  type="date"
                  value={addDue}
                  onChange={(e) => setAddDue(e.target.value)}
                  className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors"
                />
              </div>
              <div>
                <label className="font-label-md text-label-md text-muted-foreground block mb-xs">Status</label>
                <select
                  value={addStatus}
                  onChange={(e) => setAddStatus(e.target.value)}
                  className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors"
                >
                  <option value="todo">To Do</option>
                  <option value="in_progress">In Progress</option>
                  <option value="done">Done</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-sm mt-lg">
              <button
                onClick={() => setAddOpen(false)}
                className="px-sm py-xs rounded border border-outline-variant text-muted-foreground hover:text-foreground font-label-md text-label-md transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={submitAddTask}
                disabled={!addTitle.trim() || adding}
                className="px-sm py-xs rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98] disabled:opacity-50"
              >
                {adding ? "Adding..." : "Add Task"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Project Dialog */}
      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setEditOpen(false)} />
          <div className="relative w-full max-w-sm bg-surface-container-low border border-outline-variant rounded-xl p-lg shadow-cmdk animate-scale-in">
            <div className="flex items-center justify-between mb-md">
              <h3 className="font-headline-md text-headline-md text-foreground">Edit Project</h3>
              <button onClick={() => setEditOpen(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-md">
              <div>
                <label className="font-label-md text-label-md text-muted-foreground block mb-xs">Title</label>
                <input autoFocus value={editTitle} onChange={(e) => setEditTitle(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") saveProjectEdit(); }} className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors" />
              </div>
              <div>
                <label className="font-label-md text-label-md text-muted-foreground block mb-xs">Status</label>
                <select value={editStatus} onChange={(e) => setEditStatus(e.target.value)} className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors">
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="completed">Completed</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-sm mt-lg">
              <button onClick={() => setEditOpen(false)} className="px-sm py-xs rounded border border-outline-variant text-muted-foreground hover:text-foreground font-label-md text-label-md transition-colors">Cancel</button>
              <button onClick={saveProjectEdit} disabled={!editTitle.trim() || saving} className="px-sm py-xs rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98] disabled:opacity-50">
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Project Confirmation */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setDeleteConfirm(false)} />
          <div className="relative w-full max-w-sm bg-surface-container-low border border-outline-variant rounded-xl p-lg shadow-cmdk animate-scale-in">
            <h3 className="font-title-lg text-title-lg mb-sm">Delete Project?</h3>
            <p className="text-body-md text-muted-foreground mb-lg">&quot;{project.title}&quot; and all its tasks will be permanently removed.</p>
            <div className="flex justify-end gap-sm">
              <button onClick={() => setDeleteConfirm(false)} className="px-sm py-xs rounded border border-outline-variant text-muted-foreground hover:text-foreground font-label-md text-label-md transition-colors">Cancel</button>
              <button onClick={confirmDeleteProject} disabled={deleting} className="px-sm py-xs rounded bg-destructive text-on-destructive font-label-md text-label-md hover:brightness-110 active:scale-[0.98] disabled:opacity-50">
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
