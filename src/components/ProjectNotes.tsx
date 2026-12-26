"use client";

import { useCallback, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { createClient } from "@/lib/supabase/client";
import { runMutation } from "@/lib/mutate";

const BlockNoteEditor = dynamic(() => import("./shared/BlockNoteEditor"), {
  ssr: false,
  loading: () => <div className="min-h-[400px] animate-pulse bg-surface-container-low rounded" />,
});

interface ProjectNotesProps {
  userId: string;
  projectId: string;
  notes: unknown;
}

export function ProjectNotes({ userId, projectId, notes }: ProjectNotesProps) {
  const [saving, setSaving] = useState(false);
  const supabase = createClient();
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const save = useCallback(
    (content: string) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(async () => {
        setSaving(true);
        await runMutation({
          request: () => supabase.from("projects").update({ notes: JSON.parse(content) }).eq("id", projectId).select("id"),
          revalidateKeys: [`projects:${userId}`],
          errorMsg: "Couldn't save notes",
        });
        setSaving(false);
      }, 1000);
    },
    [projectId, supabase, userId]
  );

  return (
    <div className="relative">
      {saving && (
        <div className="absolute top-sm right-sm font-label-md text-label-md text-muted-foreground bg-surface-container px-xs py-[2px] rounded z-10">
          Saving...
        </div>
      )}
      <BlockNoteEditor initialContent={notes} onChange={save} />
    </div>
  );
}
