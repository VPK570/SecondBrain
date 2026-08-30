"use client";

import { useState, useMemo } from "react";
import { Plus, CheckCircle2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Subject, Assignment } from "@/lib/queries";

interface AssignmentsTabProps {
  userId: string;
  subjects: Subject[];
  assignments: Assignment[];
  mutateAssignments: () => void;
}

const PRIORITY_COLORS: Record<string, string> = {
  low: "bg-blue-500",
  medium: "bg-yellow-500",
  high: "bg-destructive",
};

export function AssignmentsTab({
  userId,
  subjects,
  assignments,
  mutateAssignments,
}: AssignmentsTabProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? "");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState("medium");
  const [saving, setSaving] = useState(false);
  const [filter, setFilter] = useState<"all" | "todo" | "done">("all");

  const supabase = createClient();
  const subjectMap = useMemo(
    () => Object.fromEntries(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  const today = new Date().toISOString().split("T")[0];

  const filtered = useMemo(() => {
    let result = [...assignments];
    if (filter === "todo") result = result.filter((a) => a.status !== "done");
    if (filter === "done") result = result.filter((a) => a.status === "done");
    return result.sort((a, b) => {
      if (a.status === "done" && b.status !== "done") return 1;
      if (a.status !== "done" && b.status === "done") return -1;
      return a.due_date.localeCompare(b.due_date);
    });
  }, [assignments, filter]);

  const stats = useMemo(() => {
    const total = assignments.length;
    const done = assignments.filter((a) => a.status === "done").length;
    const overdue = assignments.filter(
      (a) => a.status !== "done" && a.due_date < today
    ).length;
    const dueSoon = assignments.filter(
      (a) => a.status !== "done" && a.due_date >= today
    ).length;
    return { total, done, overdue, dueSoon };
  }, [assignments, today]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !dueDate) return;
    setSaving(true);
    await supabase.from("assignments").insert({
      user_id: userId,
      subject_id: subjectId,
      title: title.trim(),
      due_date: dueDate,
      priority,
    });
    setSaving(false);
    setTitle("");
    setDueDate("");
    setPriority("medium");
    setShowAdd(false);
    mutateAssignments();
  }

  async function toggleDone(id: string, currentStatus: string) {
    const newStatus = currentStatus === "done" ? "todo" : "done";
    await supabase.from("assignments").update({ status: newStatus }).eq("id", id);
    mutateAssignments();
  }

  function daysUntil(dateStr: string): number {
    return Math.ceil((new Date(dateStr).getTime() - Date.now()) / 86400000);
  }

  return (
    <div className="flex flex-col gap-gutter">
      {/* Stats + Filter */}
      <div className="flex flex-wrap items-center gap-gutter">
        <div className="flex gap-sm">
          {(["all", "todo", "done"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-sm py-xs rounded font-label-md text-label-md transition-colors ${
                filter === f
                  ? "bg-primary-container text-on-primary-container"
                  : "text-muted-foreground hover:text-foreground hover:bg-surface-container-high"
              }`}
            >
              {f === "all" ? `All (${stats.total})` : f === "todo" ? `To Do (${stats.dueSoon + stats.overdue})` : `Done (${stats.done})`}
            </button>
          ))}
        </div>
        {stats.overdue > 0 && (
          <span className="font-label-md text-label-md text-destructive">
            {stats.overdue} overdue
          </span>
        )}
      </div>

      {/* Assignment list */}
      <div className="surface-1 rounded-lg overflow-hidden">
        {filtered.length === 0 ? (
          <div className="px-md py-lg text-center">
            <p className="text-muted-foreground font-body-md text-body-md">
              {filter === "done"
                ? "No completed assignments."
                : "No assignments yet. Add one to get started."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-outline-variant/50">
            {filtered.map((a) => {
              const subject = subjectMap[a.subject_id];
              const days = daysUntil(a.due_date);
              const isOverdue = a.status !== "done" && days < 0;

              return (
                <div
                  key={a.id}
                  className="flex items-center gap-sm px-md py-sm hover:bg-surface-container-high transition-colors group"
                >
                  <button
                    onClick={() => toggleDone(a.id, a.status)}
                    className="shrink-0"
                  >
                    <div
                      className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${
                        a.status === "done"
                          ? "bg-primary-container border-primary-container"
                          : "border-outline-variant group-hover:border-primary-container"
                      }`}
                    >
                      {a.status === "done" && (
                        <CheckCircle2 className="w-3 h-3 text-on-primary-container" />
                      )}
                    </div>
                  </button>

                  <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${PRIORITY_COLORS[a.priority]}`} />

                  <div className="flex-1 min-w-0">
                    <p
                      className={`font-body-md text-body-md truncate ${
                        a.status === "done"
                          ? "text-muted-foreground line-through"
                          : "text-foreground"
                      }`}
                    >
                      {a.title}
                    </p>
                    <div className="flex items-center gap-sm mt-xs">
                      <span
                        className="font-label-md text-label-md px-xs py-[2px] rounded"
                        style={{
                          backgroundColor: subject?.color + "20",
                          color: subject?.color,
                        }}
                      >
                        {subject?.name ?? "Unknown"}
                      </span>
                      <span className="font-label-md text-label-md text-muted-foreground">
                        {new Date(a.due_date + "T00:00:00").toLocaleDateString(
                          "en-US",
                          { month: "short", day: "numeric" }
                        )}
                      </span>
                    </div>
                  </div>

                  <span
                    className={`font-label-md text-label-md whitespace-nowrap ${
                      isOverdue
                        ? "text-destructive"
                        : days <= 3
                        ? "text-yellow-500"
                        : "text-muted-foreground"
                    }`}
                  >
                    {isOverdue
                      ? `${Math.abs(days)}d overdue`
                      : days === 0
                      ? "Today"
                      : days === 1
                      ? "Tomorrow"
                      : `in ${days}d`}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add form */}
      {!showAdd ? (
        <button
          onClick={() => setShowAdd(true)}
          className="surface-1 rounded-lg p-md border-2 border-dashed border-outline-variant hover:border-primary-container transition-colors flex items-center justify-center gap-sm text-muted-foreground hover:text-foreground"
        >
          <Plus className="w-5 h-5" />
          <span className="font-body-md text-body-md">Add Assignment</span>
        </button>
      ) : (
        <form
          onSubmit={handleAdd}
          className="surface-1 rounded-lg p-md border border-primary-container/30"
        >
          <div className="flex items-center justify-between mb-md">
            <h3 className="font-headline-md text-headline-md text-foreground">
              New Assignment
            </h3>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm">
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Assignment title"
              className="bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors"
            />
            <select
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
              className="bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors"
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors"
            />
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              className="bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors"
            >
              <option value="low">Low priority</option>
              <option value="medium">Medium priority</option>
              <option value="high">High priority</option>
            </select>
          </div>

          <div className="flex justify-end gap-sm mt-md">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-sm py-xs rounded border border-outline-variant text-muted-foreground hover:text-foreground font-label-md text-label-md transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!title.trim() || !dueDate || saving}
              className="px-sm py-xs rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? "Adding..." : "Add"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
