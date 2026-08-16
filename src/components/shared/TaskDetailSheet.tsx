"use client";

import { X, Share, FolderOpen, ChevronDown, Calendar, Tag, Flag, Clock } from "lucide-react";

interface TaskDetailSheetProps {
  open: boolean;
  onClose: () => void;
  task?: {
    title: string;
    project: string;
    status: string;
    priority: string;
    dueDate: string;
    content: string;
  };
}

const defaultTask = {
  title: "Final Research Paper",
  project: "Biomedical Engineering",
  status: "In Progress",
  priority: "High",
  dueDate: "Dec 15, 2024",
  content: "Review literature on neural interfaces.",
};

export function TaskDetailSheet({ open, onClose, task }: TaskDetailSheetProps) {
  const t = task || defaultTask;

  if (!open) return null;

  return (
    <>
      {/* Overlay */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40 transition-opacity animate-fade-in"
        onClick={onClose}
      />

      {/* Slide-over */}
      <div className="fixed right-0 top-0 h-full w-full md:w-[40%] bg-[#1A1A1A] border-l border-outline-variant z-50 flex flex-col shadow-sheet animate-slide-in-right">
        {/* Header */}
        <header className="flex items-center justify-between p-md border-b border-outline-variant shrink-0">
          <div className="flex items-center gap-sm text-muted-foreground">
            <FolderOpen className="w-4 h-4" />
            <button className="font-label-md text-label-md hover:text-primary transition-colors flex items-center group">
              {t.project}
              <ChevronDown className="w-4 h-4 ml-xs opacity-0 group-hover:opacity-100 transition-opacity" />
            </button>
          </div>
          <div className="flex items-center gap-sm">
            <button className="p-xs text-muted-foreground hover:text-foreground hover:bg-surface-container-high rounded transition-colors">
              <Share className="w-4 h-4" />
            </button>
            <button
              onClick={onClose}
              className="p-xs text-muted-foreground hover:text-foreground hover:bg-surface-container-high rounded transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="flex flex-1 overflow-hidden">
          {/* Main Content - Editor */}
          <div className="flex-1 flex flex-col overflow-y-auto p-lg border-r border-outline-variant">
            {/* Title */}
            <h1 className="font-display text-display text-foreground outline-none placeholder:text-muted-foreground/50 focus:border-b focus:border-primary border-b border-transparent pb-xs mb-lg transition-colors duration-200">
              {t.title}
            </h1>

            {/* Editor Area */}
            <div className="flex-1 font-body-lg text-body-lg text-foreground space-y-md cursor-text">
              <p className="outline-none min-h-[26px]">{t.content}</p>
              <p className="outline-none min-h-[26px] text-muted-foreground">
                Type &apos;/&apos; for commands
              </p>
            </div>
          </div>

          {/* Right Sidebar - Metadata */}
          <aside className="w-64 bg-surface-container-low p-md overflow-y-auto space-y-lg shrink-0">
            {/* Status */}
            <div className="space-y-sm">
              <label className="font-label-md text-label-md text-muted-foreground flex items-center gap-xs">
                <Clock className="w-3 h-3" />
                Status
              </label>
              <select className="w-full bg-surface-container border border-outline-variant rounded px-sm py-xs font-body-md text-body-md text-foreground focus:outline-none focus:border-primary">
                <option>To Do</option>
                <option selected>In Progress</option>
                <option>Done</option>
              </select>
            </div>

            {/* Priority */}
            <div className="space-y-sm">
              <label className="font-label-md text-label-md text-muted-foreground flex items-center gap-xs">
                <Flag className="w-3 h-3" />
                Priority
              </label>
              <select className="w-full bg-surface-container border border-outline-variant rounded px-sm py-xs font-body-md text-body-md text-foreground focus:outline-none focus:border-primary">
                <option>Low</option>
                <option selected>High</option>
                <option>Urgent</option>
              </select>
            </div>

            {/* Due Date */}
            <div className="space-y-sm">
              <label className="font-label-md text-label-md text-muted-foreground flex items-center gap-xs">
                <Calendar className="w-3 h-3" />
                Due Date
              </label>
              <input
                type="text"
                defaultValue={t.dueDate}
                className="w-full bg-surface-container border border-outline-variant rounded px-sm py-xs font-body-md text-body-md text-foreground focus:outline-none focus:border-primary"
              />
            </div>

            {/* Tags */}
            <div className="space-y-sm">
              <label className="font-label-md text-label-md text-muted-foreground flex items-center gap-xs">
                <Tag className="w-3 h-3" />
                Tags
              </label>
              <div className="flex flex-wrap gap-xs">
                <span className="inline-flex items-center px-xs py-[2px] rounded bg-primary-container/10 border border-primary-container/20 font-label-md text-[10px] text-primary">
                  research
                </span>
                <span className="inline-flex items-center px-xs py-[2px] rounded bg-surface-container-high border border-outline-variant font-label-md text-[10px] text-muted-foreground">
                  + Add
                </span>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
