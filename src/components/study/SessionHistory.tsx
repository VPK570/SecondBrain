"use client";

import { useState } from "react";
import { Pencil, Trash2, X, Clock } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { runMutation } from "@/lib/mutate";
import type { StudySession } from "@/lib/queries";

interface SessionHistoryProps {
  sessions: StudySession[];
  mutateSessions: () => void;
}

export function SessionHistory({ sessions, mutateSessions }: SessionHistoryProps) {
  const [editSession, setEditSession] = useState<StudySession | null>(null);
  const [editDuration, setEditDuration] = useState(30);
  const [editNotes, setEditNotes] = useState("");
  const [editDate, setEditDate] = useState("");
  const [updating, setUpdating] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState<StudySession | null>(null);
  const [deleting, setDeleting] = useState(false);

  const supabase = createClient();

  const sorted = [...sessions].sort((a, b) => b.date.localeCompare(a.date));

  function openEdit(s: StudySession) {
    setEditSession(s);
    setEditDuration(s.duration_minutes);
    setEditNotes(s.notes ?? "");
    setEditDate(s.date);
  }

  async function saveEdit() {
    if (!editSession) return;
    setUpdating(true);
    const res = await runMutation({
      request: () => supabase.from("study_sessions").update({
      duration_minutes: editDuration,
      notes: editNotes || null,
      date: editDate,
    }).eq("id", editSession.id).select(),
      errorMsg: "Couldn't save study session",
    });
    setUpdating(false);
    if (!res.ok) return;
    setEditSession(null);
    mutateSessions();
  }

  async function confirmDelete() {
    if (!deleteConfirm) return;
    setDeleting(true);
    const res = await runMutation({
      request: () => supabase.from("study_sessions").delete().eq("id", deleteConfirm.id).select(),
      errorMsg: "Couldn't delete study session",
    });
    setDeleting(false);
    if (!res.ok) return;
    setDeleteConfirm(null);
    mutateSessions();
  }

  if (sorted.length === 0) return null;

  return (
    <div className="mt-sm">
      <h4 className="font-label-md text-label-md text-muted-foreground mb-xs">Session History</h4>
      <div className="space-y-xs max-h-[200px] overflow-y-auto">
        {sorted.map((s) => (
          <div key={s.id} className="flex items-center gap-sm text-body-sm group py-[2px]">
            <Clock className="w-3 h-3 text-muted-foreground shrink-0" />
            <span className="font-label-md text-label-md text-muted-foreground whitespace-nowrap">
              {new Date(s.date + "T00:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}
            </span>
            <span className="font-body-sm text-body-sm text-foreground">{s.duration_minutes}m</span>
            {s.notes && <span className="font-body-sm text-body-sm text-muted-foreground truncate flex-1">{s.notes}</span>}
            <div className="flex items-center gap-xs opacity-0 group-hover:opacity-100 transition-opacity ml-auto">
              <button onClick={() => openEdit(s)} className="text-muted-foreground hover:text-foreground">
                <Pencil className="w-3 h-3" />
              </button>
              <button onClick={() => setDeleteConfirm(s)} className="text-muted-foreground hover:text-destructive">
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Edit Session Dialog */}
      {editSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setEditSession(null)} />
          <div className="relative w-full max-w-sm bg-surface-container-low border border-outline-variant rounded-xl p-lg shadow-cmdk animate-scale-in">
            <div className="flex items-center justify-between mb-md">
              <h3 className="font-headline-md text-headline-md text-foreground">Edit Session</h3>
              <button onClick={() => setEditSession(null)} className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-sm">
              <div className="flex items-center gap-sm">
                <label className="font-label-md text-label-md text-muted-foreground">Duration</label>
                <input type="number" min={1} max={480} value={editDuration} onChange={(e) => setEditDuration(Number(e.target.value))} className="w-16 bg-surface border border-outline-variant rounded px-xs py-[2px] font-body-md text-body-md text-foreground text-center focus:outline-none focus:border-primary" />
                <span className="font-label-md text-label-md text-muted-foreground">min</span>
              </div>
              <input type="date" value={editDate} onChange={(e) => setEditDate(e.target.value)} className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors" />
              <input value={editNotes} onChange={(e) => setEditNotes(e.target.value)} placeholder="Notes (optional)" className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors" />
            </div>
            <div className="flex justify-end gap-sm mt-lg">
              <button onClick={() => setEditSession(null)} className="px-sm py-xs rounded border border-outline-variant text-muted-foreground hover:text-foreground font-label-md text-label-md transition-colors">Cancel</button>
              <button onClick={saveEdit} disabled={editDuration <= 0 || updating} className="px-sm py-xs rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98] disabled:opacity-50">
                {updating ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Session Confirmation */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setDeleteConfirm(null)} />
          <div className="relative w-full max-w-sm bg-surface-container-low border border-outline-variant rounded-xl p-lg shadow-cmdk animate-scale-in">
            <h3 className="font-title-lg text-title-lg mb-sm">Delete Session?</h3>
            <p className="text-body-md text-muted-foreground mb-lg">This study session will be permanently removed.</p>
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
