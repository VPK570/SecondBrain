"use client";

import { useRef, useState, type FormEvent } from "react";
import { Icon, Pill } from "@/components/retro";
import { dueDayKey } from "@/lib/dates";
import { parseQuickAdd, type QuickAddResult } from "@/lib/parseQuickAdd";
import type { Project } from "@/lib/queries";
import { createTask } from "@/lib/taskActions";
import { clock, dayInText, dayName } from "@/lib/taskWhen";
import { toast } from "@/lib/toast";

export interface QuickAddProps {
  userId: string;
  /** For "#college" in the text. */
  projects: Project[];
  /** Puts every new task in this project. */
  projectId?: string;
}

function whenText(result: QuickAddResult, name: (day: string) => string) {
  if (!result.dueDate) return null;
  const day = name(dueDayKey(result.dueDate));
  return result.hasTime ? `${day}, ${clock(new Date(result.dueDate))}` : day;
}

/** One line to add a task. It understands "call mom tomorrow 5pm !high #personal". */
export function QuickAdd({ userId, projects, projectId }: QuickAddProps) {
  const [text, setText] = useState("");
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const result = text.trim() ? parseQuickAdd(text, projects) : null;

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!result?.title || saving) return;
    setSaving(true);
    const created = await createTask(userId, {
      title: result.title,
      due_date: result.dueDate,
      priority: result.priority ?? "low",
      project_id: projectId ?? result.project?.id ?? null,
    });
    setSaving(false);
    // If it wasn't saved, the text stays for another try.
    if (!created) return;
    setText("");
    inputRef.current?.focus();
    const when = whenText(result, dayInText);
    toast.success(when ? `Added for ${when}` : "Added");
  }

  return (
    <form onSubmit={add} className="px-[21px] pt-3">
      <div className="pixel-box flex h-[50px] items-center bg-panel pl-3.5 focus-within:pixel-task">
        <Icon name="plus" className="mr-2.5 text-dim" />
        <input
          ref={inputRef}
          value={text}
          readOnly={saving}
          onChange={(event) => setText(event.target.value)}
          aria-label="Add a task"
          placeholder="Call mom tomorrow 5pm"
          enterKeyHint="done"
          autoComplete="off"
          className="h-full min-w-0 flex-1 bg-transparent text-[17px] font-medium placeholder:text-dim focus:outline-none"
        />
        {result && (
          <button
            type="submit"
            disabled={!result.title || saving}
            aria-busy={saving || undefined}
            className="h-full shrink-0 bg-task px-4 font-pixel text-pixel text-on-fill disabled:opacity-50"
          >
            Add
          </button>
        )}
      </div>
      {result && (
        <p aria-live="polite" className="mt-2.5 flex flex-wrap gap-2">
          <Pill>{whenText(result, dayName) ?? "No date"}</Pill>
          {result.priority && <Pill>Priority: {result.priority}</Pill>}
          {result.project && !projectId && <Pill>{result.project.title}</Pill>}
          {result.unknownProject && !projectId && <Pill>No project called {result.unknownProject}</Pill>}
        </p>
      )}
    </form>
  );
}
