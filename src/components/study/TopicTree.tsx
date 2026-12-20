"use client";

import { useState } from "react";
import { Plus, ChevronDown, ChevronRight, Pencil, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { runMutation } from "@/lib/mutate";
import type { Topic } from "@/lib/queries";
import { SessionLog } from "./SessionLog";

interface TopicTreeProps {
  subjectId: string;
  topics: Topic[];
  userId: string;
  mutateTopics: () => void;
  mutateSessions: () => void;
  color: string;
  parentId?: string | null;
  depth?: number;
}

const CONFIDENCE_COLORS: Record<string, string> = {
  not_started: "text-muted-foreground bg-surface-container-high",
  weak: "text-destructive bg-destructive/10",
  medium: "text-yellow-500 bg-yellow-500/10",
  strong: "text-primary-container bg-primary-container/10",
};



export function TopicTree({
  subjectId,
  topics,
  userId,
  mutateTopics,
  mutateSessions,
  color,
  parentId = null,
  depth = 0,
}: TopicTreeProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [showAdd, setShowAdd] = useState(false);
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [sessionTopicId, setSessionTopicId] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");

  const [deleteConfirm, setDeleteConfirm] = useState<Topic | null>(null);
  const [deleting, setDeleting] = useState(false);

  const supabase = createClient();
  const children = topics.filter((t) => t.parent_id === parentId);

  function toggleExpand(id: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    const res = await runMutation({
      request: () => supabase.from("topics").insert({
      subject_id: subjectId,
      user_id: userId,
      parent_id: parentId,
      name: newName.trim(),
    }).select(),
      errorMsg: "Couldn't save topic",
    });
    setCreating(false);
    if (!res.ok) return;
    setNewName("");
    setShowAdd(false);
    mutateTopics();
  }

  async function updateConfidence(id: string, confidence: string) {
    const res = await runMutation({
      request: () => supabase
      .from("topics")
      .update({ confidence, last_studied_at: new Date().toISOString() })
      .eq("id", id).select(),
      errorMsg: "Couldn't save topic",
    });
    if (!res.ok) return;
    mutateTopics();
  }

  function startEdit(topic: Topic) {
    setEditingId(topic.id);
    setEditName(topic.name);
  }

  async function saveEdit(id: string) {
    if (!editName.trim()) return;
    const res = await runMutation({
      request: () => supabase.from("topics").update({ name: editName.trim() }).eq("id", id).select(),
      errorMsg: "Couldn't save topic",
    });
    if (!res.ok) return;
    setEditingId(null);
    mutateTopics();
  }

  async function confirmDeleteTopic() {
    if (!deleteConfirm) return;
    setDeleting(true);
    const res = await runMutation({
      request: () => supabase.from("topics").delete().eq("id", deleteConfirm.id).select(),
      errorMsg: "Couldn't delete topic",
    });
    setDeleting(false);
    if (!res.ok) return;
    setDeleteConfirm(null);
    mutateTopics();
  }

  if (children.length === 0 && !showAdd && parentId !== null) return null;

  return (
    <div className={depth > 0 ? "ml-md border-l border-outline-variant pl-sm" : ""}>
      {children.map((topic) => {
        const hasChildren = topics.some((t) => t.parent_id === topic.id);
        const isExpanded = expandedIds.has(topic.id);
        const lastReviewed = topic.last_studied_at
          ? Math.floor(
              (Date.now() - new Date(topic.last_studied_at).getTime()) / 86400000
            )
          : null;

        return (
          <div key={topic.id} className="py-xs">
            <div className="flex items-center gap-sm group">
              {hasChildren ? (
                <button
                  onClick={() => toggleExpand(topic.id)}
                  className="shrink-0 text-muted-foreground hover:text-foreground"
                >
                  {isExpanded ? (
                    <ChevronDown className="w-3 h-3" />
                  ) : (
                    <ChevronRight className="w-3 h-3" />
                  )}
                </button>
              ) : (
                <div className="w-3" />
              )}

              {editingId === topic.id ? (
                <input
                  autoFocus
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  onBlur={() => saveEdit(topic.id)}
                  onKeyDown={(e) => { if (e.key === "Enter") saveEdit(topic.id); if (e.key === "Escape") setEditingId(null); }}
                  className="flex-1 bg-surface border border-outline-variant rounded px-xs py-[2px] font-body-md text-body-md text-foreground focus:outline-none focus:border-primary"
                />
              ) : (
                <span className="font-body-md text-body-md text-foreground flex-1 min-w-0 truncate">
                  {topic.name}
                </span>
              )}

              {lastReviewed !== null && (
                <span className="font-label-md text-label-md text-muted-foreground">
                  {lastReviewed === 0 ? "today" : `${lastReviewed}d ago`}
                </span>
              )}

              <select
                value={topic.confidence}
                onChange={(e) => updateConfidence(topic.id, e.target.value)}
                className={`font-label-md text-label-md px-xs py-[2px] rounded border-0 cursor-pointer ${CONFIDENCE_COLORS[topic.confidence]}`}
              >
                <option value="not_started">Not started</option>
                <option value="weak">Weak</option>
                <option value="medium">Medium</option>
                <option value="strong">Strong</option>
              </select>

              <button
                onClick={() => startEdit(topic)}
                className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground transition-opacity"
              >
                <Pencil className="w-3 h-3" />
              </button>
              <button
                onClick={() => setDeleteConfirm(topic)}
                className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive transition-opacity"
              >
                <Trash2 className="w-3 h-3" />
              </button>
              <button
                onClick={() =>
                  setSessionTopicId(sessionTopicId === topic.id ? null : topic.id)
                }
                className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground transition-opacity"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>

            {sessionTopicId === topic.id && (
              <div className="ml-8 mt-xs">
                <SessionLog
                  userId={userId}
                  subjectId={subjectId}
                  preselectedTopicId={topic.id}
                  onComplete={() => {
                    setSessionTopicId(null);
                    mutateSessions();
                    mutateTopics();
                  }}
                />
              </div>
            )}

            {isExpanded && (
              <TopicTree
                subjectId={subjectId}
                topics={topics}
                userId={userId}
                mutateTopics={mutateTopics}
                mutateSessions={mutateSessions}
                color={color}
                parentId={topic.id}
                depth={depth + 1}
              />
            )}
          </div>
        );
      })}

      {/* Add topic form */}
      {!showAdd ? (
        <button
          onClick={() => setShowAdd(true)}
          className="flex items-center gap-xs text-muted-foreground hover:text-foreground font-label-md text-label-md py-xs transition-colors"
        >
          <Plus className="w-3 h-3" />
          {parentId === null ? "Add topic" : "Add subtopic"}
        </button>
      ) : (
        <form onSubmit={handleAdd} className="flex items-center gap-xs mt-xs ml-6">
          <input
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={parentId === null ? "Topic name" : "Subtopic name"}
            className="flex-1 bg-surface border border-outline-variant rounded px-xs py-[2px] font-body-md text-body-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors"
          />
          <button
            type="submit"
            disabled={!newName.trim() || creating}
            className="text-primary-container font-label-md text-label-md disabled:opacity-50"
          >
            {creating ? "..." : "Add"}
          </button>
          <button
            type="button"
            onClick={() => { setShowAdd(false); setNewName(""); }}
            className="text-muted-foreground hover:text-foreground font-label-md text-label-md"
          >
            ×
          </button>
        </form>
      )}

      {/* Delete Topic Confirmation */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setDeleteConfirm(null)} />
          <div className="relative w-full max-w-sm bg-surface-container-low border border-outline-variant rounded-xl p-lg shadow-cmdk animate-scale-in">
            <h3 className="font-title-lg text-title-lg mb-sm">Delete Topic?</h3>
            <p className="text-body-md text-muted-foreground mb-lg">&quot;{deleteConfirm.name}&quot; and all its subtopics will be permanently removed.</p>
            <div className="flex justify-end gap-sm">
              <button onClick={() => setDeleteConfirm(null)} className="px-sm py-xs rounded border border-outline-variant text-muted-foreground hover:text-foreground font-label-md text-label-md transition-colors">Cancel</button>
              <button onClick={confirmDeleteTopic} disabled={deleting} className="px-sm py-xs rounded bg-destructive text-on-destructive font-label-md text-label-md hover:brightness-110 active:scale-[0.98] disabled:opacity-50">
                {deleting ? "Deleting..." : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
