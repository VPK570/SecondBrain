"use client";

import { useState, useMemo } from "react";
import { Plus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDue } from "@/lib/formatDue";
import { isOverdue } from "@/lib/isOverdue";
import { getPriorityColor } from "@/lib/priorityColors";
import { getProjectName } from "@/lib/getProjectName";
import { OverdueDot } from "@/components/shared/OverdueDot";
import { TaskDetailSheet } from "@/components/shared/TaskDetailSheet";
import { useTasks, useProjects, type Task } from "@/lib/queries";

interface Project {
  id: string;
  title: string;
}

interface TasksListClientProps {
  userId: string;
  initialTasks: Task[];
  initialProjects: Project[];
}

type StatusFilter = "all" | "todo" | "in_progress" | "done";
type PriorityFilter = "all" | "high" | "medium" | "low";

export function TasksListClient({ userId, initialTasks, initialProjects }: TasksListClientProps) {
  const { tasks, mutate } = useTasks(userId, initialTasks);
  const { projects } = useProjects(userId, initialProjects);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>("all");
  const [addOpen, setAddOpen] = useState(false);
  const [addTitle, setAddTitle] = useState("");
  const [addProject, setAddProject] = useState("");
  const [addStatus, setAddStatus] = useState("todo");
  const [addPriority, setAddPriority] = useState("low");
  const [addDue, setAddDue] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");
  const supabase = createClient();

  const sorted = useMemo(() => {
    const filtered = tasks.filter((t) => {
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (priorityFilter !== "all" && t.priority !== priorityFilter) return false;
      return true;
    });
    return [...filtered].sort((a, b) => {
      const aOverdue = isOverdue(a.due_date, a.status);
      const bOverdue = isOverdue(b.due_date, b.status);
      if (aOverdue && !bOverdue) return -1;
      if (!aOverdue && bOverdue) return 1;
      if (a.due_date && b.due_date) return new Date(a.due_date).getTime() - new Date(b.due_date).getTime();
      if (a.due_date) return -1;
      if (b.due_date) return 1;
      return 0;
    });
  }, [tasks, statusFilter, priorityFilter]);

  async function submitAddTask() {
    if (!addTitle.trim()) return;
    setAdding(true);
    const { data, error } = await supabase
      .from("tasks")
      .insert({
        title: addTitle.trim(),
        status: addStatus,
        priority: addPriority,
        due_date: addDue || null,
        project_id: addProject || null,
        user_id: userId,
      })
      .select("id, title, status, priority, due_date, project_id, content, projects!left(id, title)")
      .single();
    setAdding(false);
    if (error) {
      setAddError(error.message);
    } else if (!data) {
      setAddError("Insert blocked — you may not have permission. Try logging out and back in.");
    }
    if (data && !error) {
      setAddError("");
      await mutate();
      setAddTitle("");
      setAddProject("");
      setAddStatus("todo");
      setAddPriority("low");
      setAddDue("");
      setAddOpen(false);
    }
  }

  return (
    <div className="w-full max-w-[1200px] mx-auto px-margin-mobile md:px-margin-desktop py-md">
      {/* Header */}
      <div className="flex items-center justify-between mb-lg">
        <div>
          <h2 className="font-headline-lg text-headline-lg text-foreground tracking-tight mb-xs">
            All Tasks
          </h2>
          <p className="font-body-md text-body-md text-muted-foreground">
            {tasks.length} task{tasks.length !== 1 ? "s" : ""} across {projects.length} project{projects.length !== 1 ? "s" : ""}
          </p>
        </div>
        <button
          onClick={() => { setAddOpen(true); setAddError(""); }}
          className="flex items-center gap-xs px-sm py-xs rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98]"
        >
          <Plus className="w-4 h-4" />
          Add Task
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-sm mb-md">
        <div className="flex items-center bg-surface-container-low border border-outline-variant rounded p-xs">
          {(["all", "todo", "in_progress", "done"] as StatusFilter[]).map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={`px-sm py-xs rounded text-label-md font-label-md transition-colors ${
                statusFilter === s
                  ? "bg-secondary-container text-secondary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {s === "all" ? "All" : s === "in_progress" ? "In Progress" : s.charAt(0).toUpperCase() + s.slice(1)}
            </button>
          ))}
        </div>
        <div className="flex items-center bg-surface-container-low border border-outline-variant rounded p-xs">
          {(["all", "high", "medium", "low"] as PriorityFilter[]).map((p) => (
            <button
              key={p}
              onClick={() => setPriorityFilter(p)}
              className={`px-sm py-xs rounded text-label-md font-label-md transition-colors ${
                priorityFilter === p
                  ? "bg-secondary-container text-secondary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {p === "all" ? "All" : p.charAt(0).toUpperCase() + p.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {/* Task List */}
      {sorted.length === 0 ? (
        <div className="surface-1 rounded-lg p-lg text-center">
          <p className="text-muted-foreground font-body-md text-body-md">
            {tasks.length === 0 ? "No tasks yet. Create one to get started." : "No tasks match the current filters."}
          </p>
        </div>
      ) : (
        <div className="surface-1 rounded-lg overflow-hidden">
          <div className="grid grid-cols-[1fr_auto_auto_auto] gap-md px-md py-sm border-b border-outline-variant bg-surface-container-low font-label-md text-label-md text-muted-foreground uppercase tracking-wider text-[10px]">
            <span>Task</span>
            <span>Priority</span>
            <span>Due</span>
            <span className="w-8" />
          </div>
          {sorted.map((task) => {
            const due = formatDue(task.due_date);
            const overdue = isOverdue(task.due_date, task.status);
            return (
              <div
                key={task.id}
                onClick={() => setSelectedTask(task)}
                className="grid grid-cols-[1fr_auto_auto_auto] gap-md px-md py-sm border-b border-outline-variant/50 hover:bg-surface-container-high transition-colors cursor-pointer items-center"
              >
                <div className="flex items-center gap-sm min-w-0">
                  {overdue && <OverdueDot />}
                  <div className="min-w-0">
                    <p className="font-body-md text-body-md text-foreground truncate">{task.title}</p>
                    <p className="font-label-md text-label-md text-muted-foreground truncate">
                      {getProjectName(task)}
                    </p>
                  </div>
                </div>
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
                <div />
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
          projectName={getProjectName(selectedTask) ?? undefined}
          onUpdate={async (field, value) => {
            const { error } = await supabase.from("tasks").update({ [field]: value }).eq("id", selectedTask.id);
            if (!error) {
              setSelectedTask((prev) => (prev ? { ...prev, [field]: value } : null));
              await mutate();
            }
          }}
          onDelete={async () => {
            await supabase.from("tasks").delete().eq("id", selectedTask.id);
            setSelectedTask(null);
            await mutate();
          }}
        />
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
                <label className="font-label-md text-label-md text-muted-foreground block mb-xs">Project</label>
                <select
                  value={addProject}
                  onChange={(e) => setAddProject(e.target.value)}
                  className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors"
                >
                  <option value="">No project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-sm">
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
                <div>
                  <label className="font-label-md text-label-md text-muted-foreground block mb-xs">Priority</label>
                  <select
                    value={addPriority}
                    onChange={(e) => setAddPriority(e.target.value)}
                    className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="font-label-md text-label-md text-muted-foreground block mb-xs">Due Date</label>
                <input
                  type="date"
                  value={addDue}
                  onChange={(e) => setAddDue(e.target.value)}
                  className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors"
                />
              </div>
            </div>
            {addError && (
              <p className="text-red-400 font-body-sm text-body-sm mt-sm">{addError}</p>
            )}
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
    </div>
  );
}
