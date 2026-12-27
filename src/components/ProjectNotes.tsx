"use client";

import { DraftStatus } from "@/components/tasks/DraftStatus";
import { LazyEditor } from "@/components/tasks/LazyEditor";
import { useDraft } from "@/lib/drafts";
import { updateProject } from "@/lib/projectActions";
import type { Project } from "@/lib/queries";

/** A project's own notes. They save while you type. */
export function ProjectNotes({ userId, project }: { userId: string; project: Project }) {
  const notes = useDraft<unknown>(`project:${project.id}:notes`, project.notes, (value) =>
    updateProject(userId, project, { notes: value as string })
  );
  return (
    <div onBlur={notes.flush}>
      <LazyEditor value={notes.value} onChange={notes.set} />
      <DraftStatus of={[notes]} />
    </div>
  );
}
