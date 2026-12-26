"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, Check, X, Folder, ChevronDown, Pencil, CalendarDays } from "lucide-react";
import { LoadState } from "@/components/retro";
import { useProjects, useTasks, type Task } from "@/lib/queries";
import { dueDayKey } from "@/lib/dates";
import { useUser } from "@/lib/session";
import { deleteTask, updateTask } from "@/lib/taskActions";
import { formatDueChip } from "@/lib/parseQuickAdd";
import { isAllDayValue } from "@/lib/recurrence";

function dueLabel(due: string | null) {
  if (!due) return null;
  const allDay = isAllDayValue(due);
  return formatDueChip({ dueDate: allDay ? due.slice(0, 10) : due, hasTime: !allDay });
}

export function ReviewClient() {
  const { id: userId } = useUser();
  const taskList = useTasks(userId);
  const { tasks } = taskList;
  const { projects } = useProjects(userId);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editDue, setEditDue] = useState("");

  const itemList = useMemo(() => tasks.filter((t) => t.is_unsure && t.status !== "done"), [tasks]);

  function handleAccept(task: Task) {
    return updateTask(userId, task, { is_unsure: false });
  }

  function handleMoveToProject(task: Task, projectId: string) {
    setOpenDropdown(null);
    return updateTask(userId, task, { project_id: projectId, is_unsure: false });
  }

  function handleDiscard(task: Task) {
    return deleteTask(userId, task);
  }

  function startEdit(task: Task) {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditDue(task.due_date ? dueDayKey(task.due_date) : "");
  }

  async function saveEdit(task: Task) {
    if (!editTitle.trim()) return;
    // Only when the day was changed: writing it back would drop the time.
    const dueChanged = editDue !== (task.due_date ? dueDayKey(task.due_date) : "");
    const ok = await updateTask(userId, task, {
      title: editTitle.trim(),
      ...(dueChanged ? { due_date: editDue || null } : {}),
      is_unsure: false,
    });
    if (ok) setEditingId(null);
  }

  return (
    <div className="w-full max-w-[1200px] mx-auto px-margin-mobile md:px-margin-desktop py-md">
      {/* Header */}
      <div className="flex items-center justify-between mb-lg">
        <div>
          <h2 className="font-headline-lg text-headline-lg text-foreground tracking-tight mb-xs flex items-center gap-sm">
            <AlertTriangle className="w-6 h-6 text-yellow-500" />
            Review Required
          </h2>
          <p className="font-body-md text-body-md text-muted-foreground">
            AI classified these items with low confidence. Help them find a home.
          </p>
        </div>
        <div className="font-mono text-mono text-muted-foreground bg-surface-container-low px-sm py-xs border border-outline-variant rounded">
          {itemList.length} items
        </div>
      </div>

      {/* Items */}
      <LoadState of={[taskList]}>
      {itemList.length === 0 ? (
        <div className="surface-1 rounded-lg p-lg text-center">
          <p className="text-muted-foreground font-body-md text-body-md">
            Nothing to review. You&apos;re all caught up.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-gutter">
          {itemList.map((item) => (
            <div
              key={item.id}
              className="surface-1 rounded-lg p-md flex flex-col gap-md hover:border-outline transition-colors"
            >
              {/* Source & Confidence */}
              <div className="flex items-center justify-between">
                <span className="font-label-md text-label-md text-muted-foreground uppercase tracking-wider text-[10px]">
                  AI capture
                </span>
                <span className="font-mono text-mono text-muted-foreground text-[11px]">
                  {item.created_at ? new Date(item.created_at).toLocaleDateString() : ""}
                </span>
              </div>

              {editingId === item.id ? (
                <form
                  className="flex flex-col gap-sm"
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveEdit(item);
                  }}
                >
                  <input
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    aria-label="Title"
                    autoFocus
                    className="w-full rounded border border-outline-variant bg-surface px-sm py-xs font-body-md text-body-md text-foreground focus:border-primary focus:outline-none"
                  />
                  <div className="flex items-center gap-sm">
                    <input
                      type="date"
                      value={editDue}
                      onChange={(e) => setEditDue(e.target.value)}
                      aria-label="Due date"
                      className="rounded border border-outline-variant bg-surface px-sm py-xs font-body-md text-body-md text-foreground [color-scheme:dark] focus:border-primary focus:outline-none"
                    />
                    <button type="submit" className="rounded bg-primary-container px-sm py-xs font-label-md text-label-md text-on-primary-container">
                      Save
                    </button>
                    <button type="button" onClick={() => setEditingId(null)} className="px-sm py-xs font-label-md text-label-md text-muted-foreground">
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <p className="font-body-lg text-body-lg text-foreground">&ldquo;{item.title}&rdquo;</p>
                  <div className="flex flex-wrap items-center gap-sm text-muted-foreground">
                    <span className="font-label-md text-label-md text-primary bg-primary-container/10 px-xs py-[2px] rounded border border-primary-container/20">
                      Task
                    </span>
                    {dueLabel(item.due_date) && (
                      <span className="inline-flex items-center gap-1 font-label-md text-label-md">
                        <CalendarDays className="h-3.5 w-3.5" /> {dueLabel(item.due_date)}
                      </span>
                    )}
                    {item.project_id && (
                      <span className="inline-flex items-center gap-1 font-label-md text-label-md">
                        <Folder className="h-3.5 w-3.5" />
                        {projects.find((p) => p.id === item.project_id)?.title ?? "Project"}
                      </span>
                    )}
                  </div>
                </>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-sm pt-sm border-t border-outline-variant">
                <button
                  onClick={() => handleAccept(item)}
                  className="flex items-center gap-xs px-sm py-xs rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98]"
                >
                  <Check className="w-4 h-4" />
                  Accept
                </button>

                {/* Move to Project Dropdown */}
                <div className="relative">
                  <button
                    onClick={() => setOpenDropdown(openDropdown === item.id ? null : item.id)}
                    className="flex items-center gap-xs px-sm py-xs rounded border border-outline-variant text-muted-foreground hover:text-foreground hover:bg-surface-container-high font-label-md text-label-md transition-colors active:scale-[0.98]"
                  >
                    <Folder className="w-4 h-4" />
                    Move to Project
                    <ChevronDown className="w-3 h-3" />
                  </button>
                  {openDropdown === item.id && (
                    <div className="absolute top-full left-0 mt-1 w-56 bg-surface-container-low border border-outline-variant rounded-lg shadow-cmdk z-10 py-xs animate-scale-in">
                      {projects.length === 0 ? (
                        <p className="px-sm py-xs text-muted-foreground font-body-md text-body-md text-sm">
                          No projects yet
                        </p>
                      ) : (
                        projects.map((project) => (
                          <button
                            key={project.id}
                            onClick={() => handleMoveToProject(item, project.id)}
                            className="w-full flex items-center gap-sm px-sm py-xs hover:bg-surface-container-high transition-colors text-left font-body-md text-body-md text-foreground"
                          >
                            <Folder className="w-4 h-4 text-muted-foreground shrink-0" />
                            <span className="truncate">{project.title}</span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>

                <button
                  onClick={() => startEdit(item)}
                  className="flex items-center gap-xs px-sm py-xs rounded border border-outline-variant text-muted-foreground hover:text-foreground hover:bg-surface-container-high font-label-md text-label-md transition-colors active:scale-[0.98]"
                >
                  <Pencil className="w-4 h-4" />
                  Edit
                </button>

                <button
                  onClick={() => handleDiscard(item)}
                  className="flex items-center gap-xs px-sm py-xs rounded border border-outline-variant text-muted-foreground hover:text-destructive hover:bg-destructive/10 font-label-md text-label-md transition-colors active:scale-[0.98] ml-auto"
                >
                  <X className="w-4 h-4" />
                  Discard
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      </LoadState>
    </div>
  );
}
