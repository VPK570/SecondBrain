"use client";

import { useState, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import { X, FolderOpen, Calendar, Flag, Clock, Trash2 } from "lucide-react";

interface TaskDetailSheetProps {
  open: boolean;
  onClose: () => void;
  task: {
    id: string;
    title: string;
    status: string;
    priority?: string | null;
    due_date: string | null;
    content?: string | null;
  };
  projectName?: string;
  onUpdate: (field: string, value: unknown) => Promise<void>;
  onDelete?: () => void;
}

const BlockNoteEditor = dynamic(() => import("./BlockNoteEditor"), {
  ssr: false,
  loading: () => <div className="min-h-[200px] animate-pulse bg-surface-container-low rounded" />,
});

export function TaskDetailSheet({ open, onClose, task, projectName, onUpdate, onDelete }: TaskDetailSheetProps) {
  const [title, setTitle] = useState(task.title);
  const [dueDate, setDueDate] = useState(task.due_date?.split("T")[0] ?? "");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  return (
    <>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40" onClick={onClose} />
      <div className="fixed right-0 top-0 h-full w-full md:w-[50%] bg-[#1A1A1A] border-l border-outline-variant z-50 flex flex-col">
        <header className="flex items-center justify-between p-md border-b border-outline-variant shrink-0">
          <div className="flex items-center gap-sm text-muted-foreground">
            <FolderOpen className="w-4 h-4" />
            <span className="font-label-md text-label-md">{projectName ?? "No project"}</span>
          </div>
          <div className="flex items-center gap-sm">
            {onDelete && (
              <button onClick={() => setShowDeleteConfirm(true)} className="text-muted-foreground hover:text-destructive">
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>
        <div className="flex-1 overflow-y-auto p-md space-y-lg">
          <div>
            <label className="font-label-md text-label-md text-muted-foreground block mb-xs">Title</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={() => { if (title !== task.title) onUpdate("title", title); }}
              className="w-full bg-surface-container border border-outline-variant rounded px-sm py-xs font-body-md text-body-md text-foreground focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="font-label-md text-label-md text-muted-foreground block mb-xs flex items-center gap-xs">
              <Clock className="w-3 h-3" /> Status
            </label>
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
            <label className="font-label-md text-label-md text-muted-foreground block mb-xs flex items-center gap-xs">
              <Flag className="w-3 h-3" /> Priority
            </label>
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
          <div>
            <label className="font-label-md text-label-md text-muted-foreground block mb-xs flex items-center gap-xs">
              <Calendar className="w-3 h-3" /> Due Date
            </label>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              onBlur={() => { const val = dueDate || null; if (val !== (task.due_date?.split("T")[0] ?? null)) onUpdate("due_date", val); }}
              className="w-full bg-surface-container border border-outline-variant rounded px-sm py-xs font-body-md text-body-md text-foreground focus:outline-none focus:border-primary"
            />
          </div>
          <div>
            <label className="font-label-md text-label-md text-muted-foreground block mb-xs">Description</label>
            <div className="border border-outline-variant rounded overflow-hidden">
              <BlockNoteEditor initialContent={task.content ?? ""} onChange={saveContent} />
            </div>
          </div>
        </div>
      </div>

      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowDeleteConfirm(false)} />
          <div className="relative w-full max-w-sm bg-surface-container-low border border-outline-variant rounded-xl p-lg shadow-cmdk animate-scale-in">
            <h3 className="font-title-lg text-title-lg mb-sm">Delete Task?</h3>
            <p className="text-body-md text-muted-foreground mb-lg">&quot;{task.title}&quot; will be permanently removed.</p>
            <div className="flex justify-end gap-sm">
              <button onClick={() => setShowDeleteConfirm(false)} className="px-md py-xs rounded border border-outline-variant text-muted-foreground hover:text-foreground">Cancel</button>
              <button
                onClick={async () => {
                  setDeleting(true);
                  await onDelete?.();
                  setDeleting(false);
                  setShowDeleteConfirm(false);
                }}
                disabled={deleting}
                className="px-md py-xs rounded bg-destructive text-on-destructive hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
