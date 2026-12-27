"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button, Field, Sheet } from "@/components/retro";
import { discardDrafts } from "@/lib/drafts";
import { createProject, deleteProject, PROJECT_STATUS, statusOf, updateProject } from "@/lib/projectActions";
import type { Project, Task } from "@/lib/queries";
import { countText } from "@/lib/taskBulk";

const actionsClass = "mx-[3px] mb-[3px] mt-6 flex flex-wrap gap-3";

interface NewProjectSheetProps {
  userId: string;
  open: boolean;
  onClose: () => void;
  onCreated: (project: Project) => void;
}

export function NewProjectSheet({ userId, open, onClose, onCreated }: NewProjectSheetProps) {
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);

  async function create(event: FormEvent) {
    event.preventDefault();
    if (!title.trim() || saving) return;
    setSaving(true);
    const project = await createProject(userId, title.trim());
    setSaving(false);
    if (!project) return;
    setTitle("");
    onClose();
    onCreated(project);
  }

  return (
    <Sheet open={open} onClose={onClose} title="New project">
      <form onSubmit={create}>
        <Field label="Name" autoFocus value={title} placeholder="Final year project" onChange={(event) => setTitle(event.target.value)} />
        <div className={actionsClass}>
          <Button type="submit" variant="main" className="flex-1" disabled={!title.trim()} busy={saving}>
            Create
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

interface ProjectSheetProps {
  userId: string;
  /** Open while this isn't null. */
  project: Project | null;
  onClose: () => void;
}

export function EditProjectSheet({ userId, project, onClose }: ProjectSheetProps) {
  const [title, setTitle] = useState("");
  const [status, setStatus] = useState("active");
  const [saving, setSaving] = useState(false);
  const id = project?.id;

  // Filled in when it opens. A refresh of the list must not undo the typing.
  useEffect(() => {
    if (!project) return;
    setTitle(project.title);
    setStatus(statusOf(project));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!project || !title.trim() || saving) return;
    setSaving(true);
    const ok = await updateProject(userId, project, { title: title.trim(), status });
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <Sheet open={project !== null} onClose={onClose} title="Edit project">
      <form onSubmit={save}>
        <Field label="Name" value={title} onChange={(event) => setTitle(event.target.value)} />
        <Field
          as="select"
          label="Status"
          className="mt-4"
          value={status}
          hint="Done and put away projects move to the end of the list."
          onChange={(event) => setStatus(event.target.value)}
        >
          {PROJECT_STATUS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Field>
        <div className={actionsClass}>
          <Button type="submit" variant="main" className="flex-1" disabled={!title.trim()} busy={saving}>
            Save
          </Button>
        </div>
      </form>
    </Sheet>
  );
}

interface DeleteProjectSheetProps extends ProjectSheetProps {
  /** Its tasks, or null while they aren't loaded. */
  tasks: Task[] | null;
  onDeleted?: () => void;
}

export function DeleteProjectSheet({ userId, project, tasks, onClose, onDeleted }: DeleteProjectSheetProps) {
  const [deleting, setDeleting] = useState(false);

  async function remove() {
    if (!project) return;
    setDeleting(true);
    const ok = await deleteProject(userId, project);
    setDeleting(false);
    if (!ok) return;
    discardDrafts(`project:${project.id}:`);
    onClose();
    onDeleted?.();
  }

  return (
    <Sheet open={project !== null} onClose={onClose} title="Delete this project?">
      <p className="break-words text-[19px]">{project?.title}</p>
      <p className="mt-2 text-body-md text-dim">
        {tasks?.length
          ? `Its ${countText(tasks.length)} stay, finished ones too. You will find them under "No project".`
          : "Any tasks in it stay. You will find them under \"No project\"."}{" "}
        The project&apos;s own notes are deleted for good.
      </p>
      <div className={actionsClass}>
        <Button variant="main" className="flex-1" onClick={onClose}>
          Keep it
        </Button>
        <Button variant="danger" busy={deleting} onClick={() => void remove()}>
          Delete
        </Button>
      </div>
    </Sheet>
  );
}
