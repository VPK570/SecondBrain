"use client";

import { useState } from "react";
import { Plus, MoreHorizontal, Calendar, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type ViewMode = "kanban" | "list";

interface Task {
  id: string;
  title: string;
  status: string;
  priority: string | null;
  due_date: string | null;
}

interface ProjectClientProps {
  project: { id: string; title: string; description?: string };
  initialTasks: Task[];
}

const priorityColors: Record<string, string> = {
  high: "bg-destructive/10 text-destructive border-destructive/20",
  medium: "bg-primary-container/10 text-primary border-primary-container/20",
  low: "bg-surface-container-high text-muted-foreground border-outline-variant",
};

const statusLabels: Record<string, string> = {
  todo: "To Do",
  in_progress: "In Progress",
  done: "Done",
};

export function ProjectClient({ project, initialTasks }: ProjectClientProps) {
  const [view, setView] = useState<ViewMode>("kanban");
  const [tasks, setTasks] = useState(initialTasks);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const supabase = createClient();

  const columns = ["todo", "in_progress", "done"].map((status) => ({
    id: status,
    title: statusLabels[status] ?? status,
    tasks: tasks.filter((t) => t.status === status),
  }));

  async function addTask(status: string) {
    const title = prompt("Task title:");
    if (!title) return;
    const { data, error } = await supabase
      .from("tasks")
      .insert({ title, status, project_id: project.id })
      .select()
      .single();
    if (data && !error) setTasks((prev) => [...prev, data]);
  }

  function formatDue(due: string | null) {
    if (!due) return "No due date";
    const d = new Date(due);
    const now = new Date();
    if (d.toDateString() === now.toDateString()) return "Today";
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  }

  return (
    <div className="w-full max-w-[1200px] mx-auto px-margin-mobile md:px-margin-desktop py-md">
      {/* Header */}
      <div className="flex items-center justify-between mb-lg">
        <div>
          <h2 className="font-headline-lg text-headline-lg text-foreground tracking-tight mb-xs">
            {project.title}
          </h2>
          <p className="font-body-md text-body-md text-muted-foreground">
            {tasks.length} tasks
          </p>
        </div>
        <div className="flex items-center gap-sm">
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
            onClick={() => addTask("todo")}
            className="flex items-center gap-xs px-sm py-xs rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            Add Task
          </button>
        </div>
      </div>

      {/* Kanban View */}
      {view === "kanban" && (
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
              <div className="flex flex-col gap-sm min-h-[200px]">
                {col.tasks.map((task) => (
                  <div
                    key={task.id}
                    onClick={() => setSelectedTask(task)}
                    className="surface-1 rounded-lg p-md card-hover cursor-pointer group"
                  >
                    <div className="flex items-center justify-between mb-sm">
                      <span
                        className={`inline-flex items-center px-xs py-[2px] rounded border font-label-md text-[10px] ${
                          priorityColors[task.priority ?? "low"]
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
                      <Calendar className="w-3 h-3" />
                      <span className="font-label-md text-label-md text-[11px]">
                        {formatDue(task.due_date)}
                      </span>
                    </div>
                  </div>
                ))}
                <button
                  onClick={() => addTask(col.id)}
                  className="flex items-center justify-center gap-xs p-sm rounded border border-dashed border-outline-variant text-muted-foreground hover:text-foreground hover:border-outline transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span className="font-label-md text-label-md">Add Task</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* List View */}
      {view === "list" && (
        <div className="surface-1 rounded-lg overflow-hidden">
          <div className="grid grid-cols-[1fr_auto_auto_auto] gap-md px-md py-sm border-b border-outline-variant bg-surface-container-low font-label-md text-label-md text-muted-foreground uppercase tracking-wider text-[10px]">
            <span>Task</span>
            <span>Priority</span>
            <span>Due</span>
            <span className="w-8" />
          </div>
          {tasks.map((task) => (
            <div
              key={task.id}
              onClick={() => setSelectedTask(task)}
              className="grid grid-cols-[1fr_auto_auto_auto] gap-md px-md py-sm border-b border-outline-variant/50 hover:bg-surface-container-high transition-colors cursor-pointer items-center"
            >
              <span className="font-body-md text-body-md text-foreground truncate">
                {task.title}
              </span>
              <span
                className={`inline-flex items-center px-xs py-[2px] rounded border font-label-md text-[10px] ${
                  priorityColors[task.priority ?? "low"]
                }`}
              >
                {task.priority ?? "low"}
              </span>
              <span className="font-mono text-mono text-muted-foreground text-[11px] whitespace-nowrap">
                {formatDue(task.due_date)}
              </span>
              <button className="text-muted-foreground hover:text-foreground transition-colors">
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Task Detail Sheet (inline) */}
      {selectedTask && (
        <TaskDetailOverlay
          task={selectedTask}
          onClose={() => setSelectedTask(null)}
          onUpdate={async (field, value) => {
            await supabase.from("tasks").update({ [field]: value }).eq("id", selectedTask.id);
            setTasks((prev) =>
              prev.map((t) => (t.id === selectedTask.id ? { ...t, [field]: value } : t))
            );
            setSelectedTask((prev) => (prev ? { ...prev, [field]: value } : null));
          }}
        />
      )}
    </div>
  );
}

function TaskDetailOverlay({
  task,
  onClose,
  onUpdate,
}: {
  task: Task;
  onClose: () => void;
  onUpdate: (field: string, value: unknown) => Promise<void>;
}) {
  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40" onClick={onClose} />
      <div className="fixed right-0 top-0 h-full w-full md:w-[40%] bg-[#1A1A1A] border-l border-outline-variant z-50 flex flex-col">
        <header className="flex items-center justify-between p-md border-b border-outline-variant shrink-0">
          <h2 className="font-headline-md text-headline-md text-foreground">Task Details</h2>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">✕</button>
        </header>
        <div className="flex-1 overflow-y-auto p-md space-y-lg">
          <div>
            <label className="font-label-md text-label-md text-muted-foreground block mb-xs">Title</label>
            <input
              defaultValue={task.title}
              onBlur={(e) => onUpdate("title", e.target.value)}
              className="w-full bg-surface-container border border-outline-variant rounded px-sm py-xs font-body-md text-body-md text-foreground focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="font-label-md text-label-md text-muted-foreground block mb-xs">Status</label>
            <select
              defaultValue={task.status}
              onChange={(e) => onUpdate("status", e.target.value)}
              className="w-full bg-surface-container border border-outline-variant rounded px-sm py-xs font-body-md text-body-md text-foreground focus:outline-none focus:border-primary"
            >
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="done">Done</option>
            </select>
          </div>
          <div>
            <label className="font-label-md text-label-md text-muted-foreground block mb-xs">Priority</label>
            <select
              defaultValue={task.priority ?? "low"}
              onChange={(e) => onUpdate("priority", e.target.value)}
              className="w-full bg-surface-container border border-outline-variant rounded px-sm py-xs font-body-md text-body-md text-foreground focus:outline-none focus:border-primary"
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
          </div>
        </div>
      </div>
    </>
  );
}
