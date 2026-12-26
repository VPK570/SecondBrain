"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  Calendar,
  Check,
  Clock,
  Flag,
  FolderOpen,
  ListChecks,
  Plus,
  Repeat,
  Trash2,
  X,
} from "lucide-react";
import type { ChecklistItem } from "@/lib/queries";
import { dueDay, dueDayKey } from "@/lib/dates";
import { parseLocalDate } from "@/lib/parseLocalDate";
import { describeRule } from "@/lib/recurrence";

interface TaskDetailSheetProps {
  open: boolean;
  onClose: () => void;
  task: {
    id: string;
    title: string;
    status: string;
    priority?: string | null;
    due_date: string | null;
    scheduled_for?: string | null;
    content?: string | null;
    checklist?: ChecklistItem[] | null;
    estimated_minutes?: number | null;
    recurrence_rule?: string | null;
  };
  projectName?: string;
  onUpdate: (field: string, value: unknown) => Promise<void>;
  onDelete?: () => void;
}

const BlockNoteEditor = dynamic(() => import("./BlockNoteEditor"), {
  ssr: false,
  loading: () => <div className="min-h-[160px] animate-pulse rounded bg-surface-container" />,
});

function localDateStr(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function shiftDate(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDateStr(date);
}

function formatDay(value: string | null | undefined): string {
  if (!value) return "Not set";
  return parseLocalDate(value.split("T")[0]).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

/** Repeat choices anchored on the task's due date (or today). */
function repeatOptions(dueDate: string | null, current: string | null | undefined) {
  const base = dueDate ? dueDay(dueDate) : new Date();
  const weekly = `weekly:${base.getDay()}`;
  const monthly = `monthly:${base.getDate()}`;
  const values = ["daily", "weekdays", weekly, monthly];
  if (current && !values.includes(current)) values.push(current);
  return values.map((value) => ({ value, label: describeRule(value) }));
}

const priorityLabel: Record<string, string> = {
  high: "High (P1)",
  medium: "Medium (P2)",
  low: "Low (P3)",
};

export function TaskDetailSheet({
  open,
  onClose,
  task,
  projectName,
  onUpdate,
  onDelete,
}: TaskDetailSheetProps) {
  const [title, setTitle] = useState(task.title);
  const [dueDate, setDueDate] = useState(task.due_date ? dueDayKey(task.due_date) : "");
  const [newItem, setNewItem] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setTitle(task.title);
    setDueDate(task.due_date ? dueDayKey(task.due_date) : "");
    setMenuOpen(false);
  }, [task.id, task.title, task.due_date]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const saveContent = useCallback(
    (content: string) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        onUpdate("content", JSON.parse(content));
      }, 800);
    },
    [onUpdate]
  );

  if (!open) return null;

  const checklist = task.checklist ?? [];
  const doneCount = checklist.filter((item) => item.done).length;
  const isDone = task.status === "done";

  function updateChecklist(next: ChecklistItem[]) {
    onUpdate("checklist", next);
  }

  function toggleChecklistItem(id: string) {
    updateChecklist(
      checklist.map((item) => (item.id === id ? { ...item, done: !item.done } : item))
    );
  }

  function addChecklistItem() {
    const text = newItem.trim();
    if (!text) return;
    updateChecklist([
      ...checklist,
      { id: crypto.randomUUID(), text, done: false },
    ]);
    setNewItem("");
  }

  function removeChecklistItem(id: string) {
    updateChecklist(checklist.filter((item) => item.id !== id));
  }

  async function toggleComplete() {
    await onUpdate("status", isDone ? "todo" : "done");
  }

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-background/80 backdrop-blur-sm md:flex md:items-center md:justify-center md:p-lg">
      <div className="min-h-full w-full bg-surface md:min-h-0 md:max-h-[90vh] md:max-w-2xl md:overflow-y-auto md:rounded-2xl md:border md:border-outline-variant">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between border-b border-outline-variant/40 bg-surface/80 px-gutter pt-safe backdrop-blur-xl">
          <button
            type="button"
            onClick={onClose}
            aria-label="Go back"
            className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full text-on-surface transition-colors hover:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <ArrowLeft className="h-6 w-6" />
          </button>
          <span className="font-label-md text-label-md uppercase tracking-[0.2em] text-on-surface-variant">
            Task
          </span>
          <div className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((value) => !value)}
              aria-label="Task options"
              aria-expanded={menuOpen}
              className="flex h-11 w-11 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
            >
              <span className="text-xl leading-none">⋮</span>
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-12 z-30 flex w-52 flex-col gap-0.5 rounded-xl bg-surface-container-high p-1.5 shadow-2xl">
                {onDelete && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setShowDeleteConfirm(true);
                    }}
                    className="flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-left font-body-md text-body-md text-error transition-colors hover:bg-error-container/20"
                  >
                    <Trash2 className="h-5 w-5" />
                    Delete Task
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setMenuOpen(false)}
                  className="flex min-h-[44px] items-center gap-3 rounded-lg px-3 text-left font-body-md text-body-md text-on-surface transition-colors hover:bg-surface-container-highest"
                >
                  <X className="h-5 w-5 text-on-surface-variant" />
                  Close menu
                </button>
              </div>
            )}
          </div>
        </header>

        <main className="flex flex-col gap-md px-gutter pb-[calc(6rem+env(safe-area-inset-bottom))] pt-md">
          <section className="flex items-start gap-3 rounded-xl bg-surface-container-low p-md shadow-sm">
            <button
              type="button"
              role="checkbox"
              aria-checked={isDone}
              aria-label="Toggle completion"
              onClick={toggleComplete}
              className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-surface-container transition-colors hover:bg-surface-container-high active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full transition-all ${
                  isDone ? "bg-primary-container text-on-primary-container" : "bg-surface-container-highest text-transparent"
                }`}
              >
                <Check className="h-4 w-4" />
              </span>
            </button>
            <div className="min-w-0 flex-1">
              <input
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                onBlur={() => {
                  if (title.trim() && title !== task.title) onUpdate("title", title.trim());
                }}
                aria-label="Task title"
                className={`w-full rounded bg-transparent pb-1 font-headline-lg-mobile text-headline-lg-mobile font-semibold tracking-tight focus:outline-none ${
                  isDone ? "text-outline line-through" : "text-on-surface"
                }`}
              />
              <div className="mt-1 flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-secondary-container" />
                <span className="truncate font-label-sm text-label-sm text-on-surface-variant">
                  {projectName ?? "No project"}
                </span>
              </div>
            </div>
          </section>

          <section className="flex flex-col gap-3 rounded-xl bg-surface-container-low p-md shadow-sm">
            <div className="flex flex-col gap-2 rounded-lg bg-surface-container p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-surface-container-high text-primary">
                    <Calendar className="h-[18px] w-[18px]" />
                  </div>
                  <div>
                    <div className="font-label-sm text-label-sm text-on-surface-variant">Scheduled</div>
                    <div className="font-body-md text-body-md font-medium text-on-surface">
                      {task.scheduled_for ? formatDay(task.scheduled_for) : "Not scheduled"}
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 pt-1">
                <span className="mr-1 font-label-sm text-label-sm text-on-surface-variant">Shift:</span>
                {[
                  { label: "Today", value: shiftDate(0) },
                  { label: "Tomorrow", value: shiftDate(1) },
                  { label: "Next week", value: shiftDate(7) },
                ].map((option) => (
                  <button
                    key={option.label}
                    type="button"
                    onClick={() => onUpdate("scheduled_for", option.value)}
                    className={`rounded-md px-2.5 py-1 font-label-md text-label-md transition-colors ${
                      task.scheduled_for?.startsWith(option.value)
                        ? "bg-primary text-on-primary"
                        : "bg-surface-container-high text-on-surface hover:bg-surface-variant"
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
                {task.scheduled_for && (
                  <button
                    type="button"
                    onClick={() => onUpdate("scheduled_for", null)}
                    aria-label="Clear schedule"
                    className="ml-auto rounded-md p-1 text-on-surface-variant hover:text-on-surface"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="flex min-w-0 items-center gap-2.5 rounded-lg bg-surface-container p-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-secondary">
                  <Clock className="h-[18px] w-[18px]" />
                </div>
                <div className="min-w-0">
                  <div className="truncate font-label-sm text-label-sm text-on-surface-variant">Due</div>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(event) => setDueDate(event.target.value)}
                    onBlur={() => {
                      const value = dueDate || null;
                      if (value !== (task.due_date ? dueDayKey(task.due_date) : null)) onUpdate("due_date", value);
                    }}
                    aria-label="Due date"
                    className="w-full bg-transparent font-body-sm text-body-sm font-medium text-on-surface focus:outline-none [color-scheme:dark]"
                  />
                </div>
              </div>

              <div className="flex min-w-0 items-center gap-2.5 rounded-lg bg-surface-container p-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary-container/20 text-primary">
                  <Flag className="h-[18px] w-[18px]" />
                </div>
                <div className="min-w-0">
                  <div className="truncate font-label-sm text-label-sm text-on-surface-variant">Priority</div>
                  <select
                    value={task.priority ?? "low"}
                    onChange={(event) => onUpdate("priority", event.target.value)}
                    aria-label="Priority"
                    className="w-full bg-transparent font-body-sm text-body-sm font-medium text-primary focus:outline-none"
                  >
                    <option value="high">{priorityLabel.high}</option>
                    <option value="medium">{priorityLabel.medium}</option>
                    <option value="low">{priorityLabel.low}</option>
                  </select>
                </div>
              </div>

              <div className="flex min-w-0 items-center gap-2.5 rounded-lg bg-surface-container p-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-secondary-container">
                  <FolderOpen className="h-[18px] w-[18px]" />
                </div>
                <div className="min-w-0">
                  <div className="truncate font-label-sm text-label-sm text-on-surface-variant">Project</div>
                  <div className="truncate font-body-sm text-body-sm font-medium text-on-surface">
                    {projectName ?? "None"}
                  </div>
                </div>
              </div>

              <div className="flex min-w-0 items-center gap-2.5 rounded-lg bg-surface-container p-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-tertiary">
                  <Clock className="h-[18px] w-[18px]" />
                </div>
                <div className="min-w-0">
                  <div className="truncate font-label-sm text-label-sm text-on-surface-variant">Estimate</div>
                  <select
                    value={task.estimated_minutes ?? ""}
                    onChange={(event) =>
                      onUpdate("estimated_minutes", event.target.value ? Number(event.target.value) : null)
                    }
                    aria-label="Estimated minutes"
                    className="w-full bg-transparent font-body-sm text-body-sm font-medium text-on-surface focus:outline-none"
                  >
                    <option value="">None</option>
                    <option value="15">15 mins</option>
                    <option value="30">30 mins</option>
                    <option value="45">45 mins</option>
                    <option value="60">1 hour</option>
                    <option value="90">1.5 hours</option>
                  </select>
                </div>
              </div>

              <div className="col-span-2 flex min-w-0 items-center gap-2.5 rounded-lg bg-surface-container p-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-primary">
                  <Repeat className="h-[18px] w-[18px]" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-label-sm text-label-sm text-on-surface-variant">Repeat</div>
                  <select
                    value={task.recurrence_rule ?? ""}
                    onChange={(event) => onUpdate("recurrence_rule", event.target.value || null)}
                    aria-label="Repeat"
                    className="w-full bg-transparent font-body-sm text-body-sm font-medium text-on-surface focus:outline-none"
                  >
                    <option value="">Never</option>
                    {repeatOptions(task.due_date, task.recurrence_rule).map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </section>

          <section className="flex flex-col gap-md rounded-xl bg-surface-container-low p-md shadow-sm">
            <div>
              <div className="mb-2 flex items-center justify-between">
                <label htmlFor="task-notes-area" className="flex items-center gap-2 font-headline-sm text-headline-sm text-on-surface">
                  <ListChecks className="h-[18px] w-[18px] text-primary" />
                  Strategic Notes
                </label>
              </div>
              <div className="overflow-hidden rounded-lg bg-surface-container p-1">
                <BlockNoteEditor key={task.id} initialContent={task.content ?? ""} onChange={saveContent} />
              </div>
            </div>

            <div>
              <div className="mb-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h2 className="font-headline-sm text-headline-sm text-on-surface">Subtasks</h2>
                  {checklist.length > 0 && (
                    <span className="font-label-sm text-label-sm text-on-surface-variant">
                      {doneCount}/{checklist.length}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-2">
                {checklist.map((item) => (
                  <div
                    key={item.id}
                    className="flex min-h-[48px] items-center gap-3 rounded-lg bg-surface-container p-2.5 transition-colors hover:bg-surface-container-high"
                  >
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={item.done}
                      aria-label={`Toggle ${item.text}`}
                      onClick={() => toggleChecklistItem(item.id)}
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-colors ${
                        item.done
                          ? "bg-primary-container text-on-primary-container"
                          : "bg-surface-container-highest text-transparent"
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <span
                      className={`flex-1 select-none truncate font-body-md text-body-md ${
                        item.done ? "text-on-surface-variant line-through" : "text-on-surface"
                      }`}
                    >
                      {item.text}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeChecklistItem(item.id)}
                      aria-label={`Remove ${item.text}`}
                      className="text-outline-variant transition-colors hover:text-error"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))}

                <div className="flex items-center gap-2">
                  <input
                    value={newItem}
                    onChange={(event) => setNewItem(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        addChecklistItem();
                      }
                    }}
                    placeholder="Add a subtask..."
                    aria-label="New subtask"
                    className="min-h-[44px] flex-1 rounded-lg bg-surface-container px-3 font-body-md text-body-md text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                  <button
                    type="button"
                    onClick={addChecklistItem}
                    disabled={!newItem.trim()}
                    aria-label="Add subtask"
                    className="flex h-11 w-11 items-center justify-center rounded-lg bg-surface-container-high text-primary transition-colors hover:bg-surface-variant disabled:opacity-40"
                  >
                    <Plus className="h-5 w-5" />
                  </button>
                </div>
              </div>
            </div>
          </section>
        </main>

        <div className="fixed bottom-0 left-0 right-0 z-20 flex items-center gap-3 bg-surface/90 px-gutter pb-[calc(1rem+env(safe-area-inset-bottom))] pt-md backdrop-blur-xl md:sticky md:left-auto md:right-auto md:mx-auto md:max-w-2xl md:pb-md">
          <button
            type="button"
            onClick={toggleComplete}
            className={`flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl px-6 font-headline-sm text-headline-sm font-semibold shadow-lg transition-all active:scale-[0.98] ${
              isDone
                ? "bg-surface-container-high text-on-surface"
                : "bg-primary-container text-on-primary hover:bg-secondary"
            }`}
          >
            <Check className="h-5 w-5" />
            {isDone ? "Reopen Task" : "Mark Complete"}
          </button>
        </div>
      </div>

      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center px-md">
          <div className="absolute inset-0 bg-background/70 backdrop-blur-sm" onClick={() => setShowDeleteConfirm(false)} />
          <div className="relative w-full max-w-sm rounded-xl border border-outline-variant bg-surface-container-low p-lg shadow-cmdk animate-scale-in">
            <h3 className="font-title-lg text-title-lg mb-sm">Delete Task?</h3>
            <p className="mb-lg text-body-md text-muted-foreground">
              &quot;{task.title}&quot; will be permanently removed.
            </p>
            <div className="flex justify-end gap-sm">
              <button
                type="button"
                onClick={() => setShowDeleteConfirm(false)}
                className="rounded border border-outline-variant px-md py-xs text-muted-foreground hover:text-foreground"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  setDeleting(true);
                  await onDelete?.();
                  setDeleting(false);
                  setShowDeleteConfirm(false);
                }}
                disabled={deleting}
                className="rounded bg-destructive px-md py-xs text-on-destructive transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
