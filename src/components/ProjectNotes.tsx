"use client";

import { useCallback, useRef, useState } from "react";
import { BlockNoteViewRaw, useCreateBlockNote } from "@blocknote/react";
import "@blocknote/react/style.css";
import { createClient } from "@/lib/supabase/client";

interface ProjectNotesProps {
  projectId: string;
  initialNotes: string;
}

export function ProjectNotes({ projectId, initialNotes }: ProjectNotesProps) {
  const [saving, setSaving] = useState(false);
  const supabase = createClient();
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const parsed = initialNotes ? JSON.parse(initialNotes) : [];
  const blocks = parsed.length > 0 ? parsed : undefined;

  const editor = useCreateBlockNote({ initialContent: blocks });

  const save = useCallback(
    (content: string) => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(async () => {
        setSaving(true);
        await supabase
          .from("projects")
          .update({ notes: JSON.parse(content) })
          .eq("id", projectId);
        setSaving(false);
      }, 1000);
    },
    [projectId, supabase]
  );

  return (
    <div className="relative">
      {saving && (
        <div className="absolute top-sm right-sm font-label-md text-label-md text-muted-foreground bg-surface-container px-xs py-[2px] rounded z-10">
          Saving...
        </div>
      )}
      <BlockNoteViewRaw
        editor={editor}
        onChange={() => save(JSON.stringify(editor.document))}
        theme="dark"
        className="min-h-[400px]"
      />
    </div>
  );
}
