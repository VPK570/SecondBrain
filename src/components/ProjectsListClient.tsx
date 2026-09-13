"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Folder, ArrowRight, Pencil, Trash2, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useProjects, type Project } from "@/lib/queries";

interface ProjectsListClientProps {
  userId: string;
  initialProjects: Project[];
}

export function ProjectsListClient({ userId, initialProjects }: ProjectsListClientProps) {
  const { projects, mutate } = useProjects(userId, initialProjects);
  const router = useRouter();
  const supabase = createClient();

  const [editProject, setEditProject] = useState<Project | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editStatus, setEditStatus] = useState("");
  const [saving, setSaving] = useState(false);

  const [deleteConfirm, setDeleteConfirm] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);

  function openEdit(project: Project) {
    setEditProject(project);
    setEditTitle(project.title);
    setEditStatus(project.status ?? "active");
  }

  async function saveEdit() {
    if (!editTitle.trim() || !editProject) return;
    setSaving(true);
    await supabase.from("projects").update({ title: editTitle.trim(), status: editStatus }).eq("id", editProject.id);
    setSaving(false);
    setEditProject(null);
    await mutate();
  }

  async function confirmDelete() {
    if (!deleteConfirm) return;
    setDeleting(true);
    await supabase.from("projects").delete().eq("id", deleteConfirm.id);
    setDeleting(false);
    setDeleteConfirm(null);
    await mutate();
  }

  return (
    <div className="w-full max-w-[1200px] mx-auto px-margin-mobile md:px-margin-desktop py-md">
      <div className="flex items-center justify-between mb-lg">
        <div>
          <h2 className="font-headline-lg text-headline-lg text-foreground tracking-tight mb-xs">
            Projects
          </h2>
          <p className="font-body-md text-body-md text-muted-foreground">
            {projects.length} project{projects.length !== 1 ? "s" : ""}
          </p>
        </div>
      </div>

      {projects.length === 0 ? (
        <div className="surface-1 rounded-lg p-lg text-center">
          <Folder className="w-12 h-12 text-muted-foreground/30 mx-auto mb-md" />
          <p className="text-muted-foreground font-body-md text-body-md mb-sm">
            No projects yet. Create one from the sidebar.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter">
          {projects.map((project) => (
            <div
              key={project.id}
              className="surface-1 rounded-lg p-md card-hover cursor-pointer group flex flex-col"
            >
              <div className="flex items-center justify-between mb-sm">
                <Folder className="w-5 h-5 text-primary-container" />
                <div className="flex items-center gap-xs opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={(e) => { e.stopPropagation(); openEdit(project); }}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); setDeleteConfirm(project); }}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <ArrowRight className="w-4 h-4 text-muted-foreground" />
                </div>
              </div>
              <h3
                className="font-headline-md text-headline-md text-foreground font-medium mb-xs"
                onClick={() => router.push(`/projects/${project.id}`)}
              >
                {project.title}
              </h3>
              <p className="font-label-md text-label-md text-muted-foreground mt-auto">
                {project.status ?? ""} · {project.created_at ? new Date(project.created_at).toLocaleDateString() : ""}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Edit Project Dialog */}
      {editProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setEditProject(null)} />
          <div className="relative w-full max-w-sm bg-surface-container-low border border-outline-variant rounded-xl p-lg shadow-cmdk animate-scale-in">
            <div className="flex items-center justify-between mb-md">
              <h3 className="font-headline-md text-headline-md text-foreground">Edit Project</h3>
              <button onClick={() => setEditProject(null)} className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-md">
              <div>
                <label className="font-label-md text-label-md text-muted-foreground block mb-xs">Title</label>
                <input
                  autoFocus
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") saveEdit(); }}
                  className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors"
                />
              </div>
              <div>
                <label className="font-label-md text-label-md text-muted-foreground block mb-xs">Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors"
                >
                  <option value="active">Active</option>
                  <option value="paused">Paused</option>
                  <option value="done">Done</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-sm mt-lg">
              <button onClick={() => setEditProject(null)} className="px-sm py-xs rounded border border-outline-variant text-muted-foreground hover:text-foreground font-label-md text-label-md transition-colors">Cancel</button>
              <button onClick={saveEdit} disabled={!editTitle.trim() || saving} className="px-sm py-xs rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98] disabled:opacity-50">
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setDeleteConfirm(null)} />
          <div className="relative w-full max-w-sm bg-surface-container-low border border-outline-variant rounded-xl p-lg shadow-cmdk animate-scale-in">
            <h3 className="font-title-lg text-title-lg mb-sm">Delete Project?</h3>
            <p className="text-body-md text-muted-foreground mb-lg">&quot;{deleteConfirm.title}&quot; and all its tasks will be permanently removed.</p>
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
