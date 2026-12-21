"use client";

import { useState, useMemo } from "react";
import { Plus, X, Pencil, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { runMutation } from "@/lib/mutate";
import type { Subject, Assessment } from "@/lib/queries";

interface AssessmentsTabProps {
  userId: string;
  subjects: Subject[];
  assessments: Assessment[];
  mutateAssessments: () => void;
}

const TYPE_BADGES: Record<string, string> = {
  quiz: "bg-blue-500/10 text-blue-400",
  test: "bg-purple-500/10 text-purple-400",
  midterm: "bg-orange-500/10 text-orange-400",
  final: "bg-red-500/10 text-red-400",
  other: "bg-surface-container-high text-muted-foreground",
};

export function AssessmentsTab({
  userId,
  subjects,
  assessments,
  mutateAssessments,
}: AssessmentsTabProps) {
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState(subjects[0]?.id ?? "");
  const [type, setType] = useState("quiz");
  const [date, setDate] = useState("");
  const [maxMarks, setMaxMarks] = useState("");
  const [obtainedMarks, setObtainedMarks] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const [editAssessment, setEditAssessment] = useState<Assessment | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editSubjectId, setEditSubjectId] = useState("");
  const [editType, setEditType] = useState("quiz");
  const [editDate, setEditDate] = useState("");
  const [editMaxMarks, setEditMaxMarks] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [updating, setUpdating] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState<Assessment | null>(null);
  const [deleting, setDeleting] = useState(false);

  const supabase = createClient();
  const subjectMap = useMemo(
    () => Object.fromEntries(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  const today = new Date().toISOString().split("T")[0];
  const upcoming = assessments.filter((a) => a.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  const past = assessments.filter((a) => a.date < today).sort((a, b) => b.date.localeCompare(a.date));

  const avgScore = useMemo(() => {
    const graded = past.filter((a) => a.obtained_marks != null && a.max_marks != null);
    if (graded.length === 0) return null;
    const sum = graded.reduce(
      (acc, a) => acc + ((a.obtained_marks! / a.max_marks!) * 100),
      0
    );
    return Math.round(sum / graded.length);
  }, [past]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !date) return;
    setSaving(true);
    const res = await runMutation({
      request: () => supabase.from("assessments").insert({
      user_id: userId,
      subject_id: subjectId,
      title: title.trim(),
      type,
      date,
      max_marks: maxMarks ? Number(maxMarks) : null,
      obtained_marks: obtainedMarks ? Number(obtainedMarks) : null,
      notes: notes || null,
    }).select(),
      errorMsg: "Couldn't save assessment",
    });
    setSaving(false);
    if (!res.ok) return;
    setTitle("");
    setDate("");
    setMaxMarks("");
    setObtainedMarks("");
    setNotes("");
    setShowAdd(false);
    mutateAssessments();
  }

  async function updateMarks(id: string, obtained: string, max: string) {
    const res = await runMutation({
      request: () => supabase
      .from("assessments")
      .update({
        obtained_marks: obtained ? Number(obtained) : null,
        max_marks: max ? Number(max) : null,
      })
      .eq("id", id).select(),
      errorMsg: "Couldn't save assessment",
    });
    if (!res.ok) return;
    mutateAssessments();
  }

  function openEdit(a: Assessment) {
    setEditAssessment(a);
    setEditTitle(a.title);
    setEditSubjectId(a.subject_id);
    setEditType(a.type);
    setEditDate(a.date);
    setEditMaxMarks(a.max_marks?.toString() ?? "");
    setEditNotes(a.notes ?? "");
  }

  async function saveEdit() {
    if (!editTitle.trim() || !editDate || !editAssessment) return;
    setUpdating(true);
    const res = await runMutation({
      request: () => supabase.from("assessments").update({
      title: editTitle.trim(),
      subject_id: editSubjectId,
      type: editType,
      date: editDate,
      max_marks: editMaxMarks ? Number(editMaxMarks) : null,
      notes: editNotes || null,
    }).eq("id", editAssessment.id).select(),
      errorMsg: "Couldn't save assessment",
    });
    setUpdating(false);
    if (!res.ok) return;
    setEditAssessment(null);
    mutateAssessments();
  }

  async function confirmDelete() {
    if (!deleteConfirm) return;
    setDeleting(true);
    const res = await runMutation({
      request: () => supabase.from("assessments").delete().eq("id", deleteConfirm.id).select(),
      errorMsg: "Couldn't delete assessment",
    });
    setDeleting(false);
    if (!res.ok) return;
    setDeleteConfirm(null);
    mutateAssessments();
  }

  function renderAssessment(a: Assessment) {
    const subject = subjectMap[a.subject_id];
    const pct =
      a.obtained_marks != null && a.max_marks != null && a.max_marks > 0
        ? Math.round((a.obtained_marks / a.max_marks) * 100)
        : null;

    return (
      <div key={a.id} className="flex items-center gap-sm px-md py-sm hover:bg-surface-container-high transition-colors group">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-sm">
            <span className="font-body-md text-body-md text-foreground truncate">
              {a.title}
            </span>
            <span className={`font-label-md text-label-md px-xs py-[2px] rounded ${TYPE_BADGES[a.type] ?? TYPE_BADGES.other}`}>
              {a.type}
            </span>
          </div>
          <div className="flex items-center gap-sm mt-xs">
            <span
              className="font-label-md text-label-md px-xs py-[2px] rounded"
              style={{ backgroundColor: subject?.color + "20", color: subject?.color }}
            >
              {subject?.name ?? "Unknown"}
            </span>
            <span className="font-label-md text-label-md text-muted-foreground">
              {new Date(a.date + "T00:00:00").toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
              })}
            </span>
          </div>
        </div>

        {pct !== null ? (
          <span
            className={`font-headline-md text-headline-md font-semibold ${
              pct >= 80
                ? "text-primary-container"
                : pct >= 50
                ? "text-yellow-500"
                : "text-destructive"
            }`}
          >
            {pct}%
          </span>
        ) : (
          <div className="flex items-center gap-xs">
            <input
              type="number"
              min={0}
              placeholder="Mark"
              defaultValue={a.obtained_marks ?? ""}
              onBlur={(e) => updateMarks(a.id, e.target.value, "")}
              className="w-14 bg-surface border border-outline-variant rounded px-xs py-[2px] font-body-md text-body-md text-foreground text-center focus:outline-none focus:border-primary transition-colors"
            />
            <span className="font-label-md text-label-md text-muted-foreground">/</span>
            <input
              type="number"
              min={1}
              placeholder="Max"
              defaultValue={a.max_marks ?? ""}
              onBlur={(e) => updateMarks(a.id, "", e.target.value)}
              className="w-14 bg-surface border border-outline-variant rounded px-xs py-[2px] font-body-md text-body-md text-foreground text-center focus:outline-none focus:border-primary transition-colors"
            />
          </div>
        )}

        <div className="flex items-center gap-xs opacity-0 group-hover:opacity-100 transition-opacity">
          <button onClick={() => openEdit(a)} className="text-muted-foreground hover:text-foreground">
            <Pencil className="w-4 h-4" />
          </button>
          <button onClick={() => setDeleteConfirm(a)} className="text-muted-foreground hover:text-destructive">
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-gutter">
      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter">
        <div className="surface-1 rounded-lg p-md">
          <span className="font-headline-lg text-headline-lg text-foreground font-semibold">
            {upcoming.length}
          </span>
          <span className="font-body-md text-body-md text-muted-foreground mt-xs block">
            Upcoming
          </span>
        </div>
        <div className="surface-1 rounded-lg p-md">
          <span className="font-headline-lg text-headline-lg text-foreground font-semibold">
            {past.length}
          </span>
          <span className="font-body-md text-body-md text-muted-foreground mt-xs block">
            Completed
          </span>
        </div>
        {avgScore !== null && (
          <div className="surface-1 rounded-lg p-md">
            <span className="font-headline-lg text-headline-lg text-foreground font-semibold">
              {avgScore}%
            </span>
            <span className="font-body-md text-body-md text-muted-foreground mt-xs block">
              Average Score
            </span>
          </div>
        )}
      </div>

      {/* Upcoming */}
      {upcoming.length > 0 && (
        <div className="surface-1 rounded-lg overflow-hidden">
          <div className="px-md py-sm border-b border-outline-variant bg-surface-container-low">
            <h3 className="font-headline-md text-headline-md text-foreground font-medium">
              Upcoming
            </h3>
          </div>
          <div className="divide-y divide-outline-variant/50">
            {upcoming.map(renderAssessment)}
          </div>
        </div>
      )}

      {/* Past */}
      {past.length > 0 && (
        <div className="surface-1 rounded-lg overflow-hidden">
          <div className="px-md py-sm border-b border-outline-variant bg-surface-container-low">
            <h3 className="font-headline-md text-headline-md text-foreground font-medium">
              Past
            </h3>
          </div>
          <div className="divide-y divide-outline-variant/50">
            {past.map(renderAssessment)}
          </div>
        </div>
      )}

      {assessments.length === 0 && !showAdd && (
        <div className="surface-1 rounded-lg px-md py-lg text-center">
          <p className="text-muted-foreground font-body-md text-body-md">
            No assessments yet. Add your first quiz or test.
          </p>
        </div>
      )}

      {/* Add form */}
      {!showAdd ? (
        <button
          onClick={() => setShowAdd(true)}
          className="surface-1 rounded-lg p-md border-2 border-dashed border-outline-variant hover:border-primary-container transition-colors flex items-center justify-center gap-sm text-muted-foreground hover:text-foreground"
        >
          <Plus className="w-5 h-5" />
          <span className="font-body-md text-body-md">Add Assessment</span>
        </button>
      ) : (
        <form onSubmit={handleAdd} className="surface-1 rounded-lg p-md border border-primary-container/30">
          <div className="flex items-center justify-between mb-md">
            <h3 className="font-headline-md text-headline-md text-foreground">
              New Assessment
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
              placeholder="Title (e.g. Ch3 Quiz)"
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
            <select
              value={type}
              onChange={(e) => setType(e.target.value)}
              className="bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors"
            >
              <option value="quiz">Quiz</option>
              <option value="test">Test</option>
              <option value="midterm">Midterm</option>
              <option value="final">Final</option>
              <option value="other">Other</option>
            </select>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors"
            />
            <input
              type="number"
              min={1}
              value={maxMarks}
              onChange={(e) => setMaxMarks(e.target.value)}
              placeholder="Max marks (optional)"
              className="bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors"
            />
            <input
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notes (optional)"
              className="bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors"
            />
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
              disabled={!title.trim() || !date || saving}
              className="px-sm py-xs rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98] disabled:opacity-50"
            >
              {saving ? "Adding..." : "Add"}
            </button>
          </div>
        </form>
      )}

      {/* Edit Assessment Dialog */}
      {editAssessment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setEditAssessment(null)} />
          <div className="relative w-full max-w-sm bg-surface-container-low border border-outline-variant rounded-xl p-lg shadow-cmdk animate-scale-in">
            <div className="flex items-center justify-between mb-md">
              <h3 className="font-headline-md text-headline-md text-foreground">Edit Assessment</h3>
              <button onClick={() => setEditAssessment(null)} className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-sm">
              <input autoFocus value={editTitle} onChange={(e) => setEditTitle(e.target.value)} placeholder="Title" className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors" />
              <select value={editSubjectId} onChange={(e) => setEditSubjectId(e.target.value)} className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors">
                {subjects.map((s) => (<option key={s.id} value={s.id}>{s.name}</option>))}
              </select>
              <select value={editType} onChange={(e) => setEditType(e.target.value)} className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors">
                <option value="quiz">Quiz</option>
                <option value="test">Test</option>
                <option value="midterm">Midterm</option>
                <option value="final">Final</option>
                <option value="other">Other</option>
              </select>
              <input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors" />
              <input type="number" min={1} value={editMaxMarks} onChange={(e) => setEditMaxMarks(e.target.value)} placeholder="Max marks (optional)" className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors" />
              <input value={editNotes} onChange={(e) => setEditNotes(e.target.value)} placeholder="Notes (optional)" className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors" />
            </div>
            <div className="flex justify-end gap-sm mt-lg">
              <button onClick={() => setEditAssessment(null)} className="px-sm py-xs rounded border border-outline-variant text-muted-foreground hover:text-foreground font-label-md text-label-md transition-colors">Cancel</button>
              <button onClick={saveEdit} disabled={!editTitle.trim() || !editDate || updating} className="px-sm py-xs rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98] disabled:opacity-50">
                {updating ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Assessment Confirmation */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setDeleteConfirm(null)} />
          <div className="relative w-full max-w-sm bg-surface-container-low border border-outline-variant rounded-xl p-lg shadow-cmdk animate-scale-in">
            <h3 className="font-title-lg text-title-lg mb-sm">Delete Assessment?</h3>
            <p className="text-body-md text-muted-foreground mb-lg">&quot;{deleteConfirm.title}&quot; will be permanently removed.</p>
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
