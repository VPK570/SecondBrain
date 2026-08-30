"use client";

import { useState, useMemo } from "react";
import { Plus, ChevronDown, ChevronRight, Clock } from "lucide-react";
import type { Subject, Topic, StudySession } from "@/lib/queries";
import { createClient } from "@/lib/supabase/client";
import { TopicTree } from "./TopicTree";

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
    await supabase.from("subjects").insert({
      name: newName.trim(),
      exam_date: newExamDate || null,
      color: newColor,
      user_id: userId,
    });
    setCreating(false);
    setNewName("");
    setNewExamDate("");
    setNewColor("#6750A4");
    setShowAddSubject(false);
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
            <div key={subject.id} className="surface-1 rounded-lg overflow-hidden">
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
                  {expanded ? (
                    <ChevronDown className="w-4 h-4 text-muted-foreground" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-muted-foreground" />
                  )}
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
    </div>
  );
}
