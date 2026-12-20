"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { runMutation } from "@/lib/mutate";
import type { Topic } from "@/lib/queries";

interface SessionLogProps {
  userId: string;
  subjectId: string;
  preselectedTopicId?: string;
  topics?: Topic[];
  onComplete: () => void;
}

export function SessionLog({
  userId,
  subjectId,
  preselectedTopicId,
  topics = [],
  onComplete,
}: SessionLogProps) {
  const [duration, setDuration] = useState(30);
  const [selectedTopics, setSelectedTopics] = useState<string[]>(
    preselectedTopicId ? [preselectedTopicId] : []
  );
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);

  const supabase = createClient();

  function toggleTopic(id: string) {
    setSelectedTopics((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (duration <= 0) return;
    setSaving(true);

    const res = await runMutation<unknown, { id: string }>({
      request: () =>
        supabase
          .from("study_sessions")
          .insert({
            user_id: userId,
            subject_id: subjectId,
            duration_minutes: duration,
            notes: notes || null,
            date: new Date().toISOString().split("T")[0],
          })
          .select("id")
          .single(),
      errorMsg: "Couldn't log session",
    });
    if (!res.ok) {
      setSaving(false);
      return;
    }
    const session = res.data;

    if (session && selectedTopics.length > 0) {
      await runMutation({
        request: () =>
          supabase
            .from("session_topics")
            .insert(selectedTopics.map((topic_id) => ({ session_id: session.id, topic_id })))
            .select("session_id"),
        errorMsg: "Session saved, but topics weren't linked",
      });

      // Update last_studied_at for each selected topic
      const now = new Date().toISOString();
      await runMutation({
        request: () => supabase.from("topics").update({ last_studied_at: now }).in("id", selectedTopics).select("id"),
        errorMsg: "Couldn't update topic study dates",
      });
    }

    setSaving(false);
    onComplete();
  }

  return (
    <form
      onSubmit={handleSave}
      className="surface-1 rounded-lg p-sm border border-outline-variant"
    >
      <div className="flex items-center gap-sm mb-sm">
        <label className="font-label-md text-label-md text-muted-foreground whitespace-nowrap">
          Duration
        </label>
        <input
          type="number"
          min={1}
          max={480}
          value={duration}
          onChange={(e) => setDuration(Number(e.target.value))}
          className="w-16 bg-surface border border-outline-variant rounded px-xs py-[2px] font-body-md text-body-md text-foreground text-center focus:outline-none focus:border-primary transition-colors"
        />
        <span className="font-label-md text-label-md text-muted-foreground">min</span>
      </div>

      {topics.length > 0 && (
        <div className="mb-sm">
          <label className="font-label-md text-label-md text-muted-foreground block mb-xs">
            Topics covered
          </label>
          <div className="flex flex-wrap gap-xs max-h-[100px] overflow-y-auto">
            {topics.map((topic) => (
              <button
                key={topic.id}
                type="button"
                onClick={() => toggleTopic(topic.id)}
                className={`font-label-md text-label-md px-xs py-[2px] rounded border transition-colors ${
                  selectedTopics.includes(topic.id)
                    ? "bg-primary-container/20 border-primary-container text-foreground"
                    : "border-outline-variant text-muted-foreground hover:text-foreground"
                }`}
              >
                {topic.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <input
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Notes (optional)"
        className="w-full bg-surface border border-outline-variant rounded px-xs py-[2px] font-body-md text-body-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors mb-sm"
      />

      <div className="flex justify-end gap-sm">
        <button
          type="button"
          onClick={onComplete}
          className="px-sm py-[2px] rounded border border-outline-variant text-muted-foreground hover:text-foreground font-label-md text-label-md transition-colors"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={duration <= 0 || saving}
          className="px-sm py-[2px] rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98] disabled:opacity-50"
        >
          {saving ? "Saving..." : "Log Session"}
        </button>
      </div>
    </form>
  );
}
