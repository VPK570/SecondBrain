"use client";

import { useState, useMemo } from "react";
import { Plus, ChevronDown, ChevronRight, Clock, Pencil, Trash2, X } from "lucide-react";
import type { Subject, Topic, StudySession } from "@/lib/queries";
import { createClient } from "@/lib/supabase/client";
import { runMutation } from "@/lib/mutate";
import { TopicTree } from "./TopicTree";
import { SessionHistory } from "./SessionHistory";

interface SubjectsTabProps {
  userId: string;
  subjects: Subject[];
  topics: Topic[];
  sessions: StudySession[];
  mutateSubjects: () => void;
  mutateTopics: () => void;
  mutateSessions: () => void;
}

export function SubjectsTab({
  userId,
  subjects,
  topics,
  sessions,
  mutateSubjects,
  mutateTopics,
  mutateSessions,
}: SubjectsTabProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showAddSubject, setShowAddSubject] = useState(false);
  const [newName, setNewName] = useState("");
  const [newExamDate, setNewExamDate] = useState("");
  const [newColor, setNewColor] = useState("#6750A4");
  const [creating, setCreating] = useState(false);

  const [editSubject, setEditSubject] = useState<Subject | null>(null);
  const [editName, setEditName] = useState("");
  const [editExamDate, setEditExamDate] = useState("");
  const [editColor, setEditColor] = useState("#6750A4");
  const [saving, setSaving] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState<Subject | null>(null);
  const [deleting, setDeleting] = useState(false);

  const supabase = createClient();

  const topicCounts = useMemo(() => {
    const counts: Record<string, { total: number; studied: number }> = {};
    for (const t of topics) {
      if (!counts[t.subject_id]) counts[t.subject_id] = { total: 0, studied: 0 };
      counts[t.subject_id].total++;
      if (t.confidence !== "not_started") counts[t.subject_id].studied++;
    }
    return counts;
  }, [topics]);

  const sessionHours = useMemo(() => {
    const hours: Record<string, number> = {};
    for (const s of sessions) {
      hours[s.subject_id] = (hours[s.subject_id] ?? 0) + s.duration_minutes / 60;
    }
    return hours;
  }, [sessions]);

  async function handleAddSubject(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    const res = await runMutation({
      request: () => supabase.from("subjects").insert({
      name: newName.trim(),
      exam_date: newExamDate || null,
      color: newColor,
      user_id: userId,
    }).select(),
      errorMsg: "Couldn't save subject",
    });
    setCreating(false);
    if (!res.ok) return;
    setNewName("");
    setNewExamDate("");
    setNewColor("#6750A4");
    setShowAddSubject(false);
    mutateSubjects();
  }

  function openEdit(subject: Subject) {
    setEditSubject(subject);
    setEditName(subject.name);
    setEditExamDate(subject.exam_date?.split("T")[0] ?? "");
    setEditColor(subject.color);
  }

  async function saveEdit() {
    if (!editName.trim() || !editSubject) return;
    setSaving(true);
    const res = await runMutation({
      request: () => supabase.from("subjects").update({
      name: editName.trim(),
      exam_date: editExamDate || null,
      color: editColor,
    }).eq("id", editSubject.id).select(),
      errorMsg: "Couldn't save subject",
    });
    setSaving(false);
    if (!res.ok) return;
    setEditSubject(null);
    mutateSubjects();
  }

  async function confirmDelete() {
    if (!deleteConfirm) return;
    setDeleting(true);
    const res = await runMutation({
      request: () => supabase.from("subjects").delete().eq("id", deleteConfirm.id).select(),
      errorMsg: "Couldn't delete subject",
    });
    setDeleting(false);
    if (!res.ok) return;
    setDeleteConfirm(null);
    mutateSubjects();
  }

  return (
    <div className="flex flex-col gap-gutter">
      {/* Subject Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter">
        {subjects.map((subject) => {
          const expanded = expandedId === subject.id;
          const counts = topicCounts[subject.id] ?? { total: 0, studied: 0 };
          const pct = counts.total > 0 ? Math.round((counts.studied / counts.total) * 100) : 0;
          const hours = sessionHours[subject.id] ?? 0;

          return (
            <div key={subject.id} className="surface-1 rounded-lg overflow-hidden group">
              <button
                onClick={() => setExpandedId(expanded ? null : subject.id)}
                className="w-full text-left p-md hover:bg-surface-container-high transition-colors"
              >
                <div className="flex items-center justify-between mb-sm">
                  <div className="flex items-center gap-sm">
                    <div
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: subject.color }}
                    />
                    <span className="font-headline-md text-headline-md text-foreground font-medium">
                      {subject.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-xs">
                    <button
                      onClick={(e) => { e.stopPropagation(); openEdit(subject); }}
                      className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground transition-all"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); setDeleteConfirm(subject); }}
                      className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-all"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    {expanded ? (
                      <ChevronDown className="w-4 h-4 text-muted-foreground" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-md text-muted-foreground font-label-md text-label-md">
                  {subject.exam_date && (
                    <span>
                      {Math.max(
                        Math.ceil(
                          (new Date(subject.exam_date).getTime() - Date.now()) / 86400000
                        ),
                        0
                      )}d to exam
                    </span>
                  )}
                  <span>{counts.total} topics</span>
                  <span className="flex items-center gap-xs">
                    <Clock className="w-3 h-3" />
                    {hours.toFixed(1)}h
                  </span>
                </div>

                {counts.total > 0 && (
                  <div className="mt-sm h-1.5 bg-surface-container-high rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: subject.color,
                      }}
                    />
                  </div>
                )}
              </button>

              {expanded && (
                <div className="border-t border-outline-variant p-md">
                  <TopicTree
                    subjectId={subject.id}
                    topics={topics.filter((t) => t.subject_id === subject.id)}
                    userId={userId}
                    mutateTopics={mutateTopics}
                    mutateSessions={mutateSessions}
                    color={subject.color}
                  />
                  <SessionHistory
                    sessions={sessions.filter((s) => s.subject_id === subject.id)}
                    mutateSessions={mutateSessions}
                  />
                </div>
              )}
            </div>
          );
        })}

        {/* Add Subject Card */}
        {!showAddSubject ? (
          <button
            onClick={() => setShowAddSubject(true)}
            className="surface-1 rounded-lg p-md border-2 border-dashed border-outline-variant hover:border-primary-container transition-colors flex items-center justify-center gap-sm min-h-[120px] text-muted-foreground hover:text-foreground"
          >
            <Plus className="w-5 h-5" />
            <span className="font-body-md text-body-md">Add Subject</span>
          </button>
        ) : (
          <form
            onSubmit={handleAddSubject}
            className="surface-1 rounded-lg p-md border border-primary-container/30"
          >
            <input
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Subject name"
              className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors mb-sm"
            />
            <input
              type="date"
              value={newExamDate}
              onChange={(e) => setNewExamDate(e.target.value)}
              className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors mb-sm"
            />
            <div className="flex items-center gap-sm mb-sm">
              <label className="font-label-md text-label-md text-muted-foreground">Color</label>
              <input
                type="color"
                value={newColor}
                onChange={(e) => setNewColor(e.target.value)}
                className="w-8 h-8 rounded cursor-pointer border-0"
              />
            </div>
            <div className="flex justify-end gap-sm">
              <button
                type="button"
                onClick={() => setShowAddSubject(false)}
                className="px-sm py-xs rounded border border-outline-variant text-muted-foreground hover:text-foreground font-label-md text-label-md transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!newName.trim() || creating}
                className="px-sm py-xs rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98] disabled:opacity-50"
              >
                {creating ? "Adding..." : "Add"}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Edit Subject Dialog */}
      {editSubject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setEditSubject(null)} />
          <div className="relative w-full max-w-sm bg-surface-container-low border border-outline-variant rounded-xl p-lg shadow-cmdk animate-scale-in">
            <div className="flex items-center justify-between mb-md">
              <h3 className="font-headline-md text-headline-md text-foreground">Edit Subject</h3>
              <button onClick={() => setEditSubject(null)} className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-md">
              <input autoFocus value={editName} onChange={(e) => setEditName(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") saveEdit(); }} placeholder="Subject name" className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors" />
              <input type="date" value={editExamDate} onChange={(e) => setEditExamDate(e.target.value)} className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors" />
              <div className="flex items-center gap-sm">
                <label className="font-label-md text-label-md text-muted-foreground">Color</label>
                <input type="color" value={editColor} onChange={(e) => setEditColor(e.target.value)} className="w-8 h-8 rounded cursor-pointer border-0" />
              </div>
            </div>
            <div className="flex justify-end gap-sm mt-lg">
              <button onClick={() => setEditSubject(null)} className="px-sm py-xs rounded border border-outline-variant text-muted-foreground hover:text-foreground font-label-md text-label-md transition-colors">Cancel</button>
              <button onClick={saveEdit} disabled={!editName.trim() || saving} className="px-sm py-xs rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98] disabled:opacity-50">
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Subject Confirmation */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setDeleteConfirm(null)} />
          <div className="relative w-full max-w-sm bg-surface-container-low border border-outline-variant rounded-xl p-lg shadow-cmdk animate-scale-in">
            <h3 className="font-title-lg text-title-lg mb-sm">Delete Subject?</h3>
            <p className="text-body-md text-muted-foreground mb-lg">&quot;{deleteConfirm.name}&quot; and all its topics, sessions, and assessments will be permanently removed.</p>
            <div className="flex justify-end gap-sm">
              <button onClick={() => setDeleteConfirm(null)} className="px-sm py-xs rounded border border-outline-variant text-muted-foreground hover:text-foreground font-label-md text-label-md transition-colors">Cancel</button>
              <button onClick={confirmDelete} disabled={deleting} className="px-sm py-xs rounded bg-destructive text-on-destructive font-label-md text-label-md hover:brightness-110 active:scale-[0.98] disabled:opacity-50">
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
