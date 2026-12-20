"use client";

import { useState } from "react";
import { AlertTriangle, Check, X, Folder, ChevronDown } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { runMutation, type DbResult } from "@/lib/mutate";
import { useProjects } from "@/lib/queries";

interface UnsureItem {
  id: string;
  title: string;
  content: Record<string, unknown>;
  created_at: string;
}

interface ReviewClientProps {
  userId: string;
  items: UnsureItem[];
}

export function ReviewClient({ userId, items }: ReviewClientProps) {
  const { projects } = useProjects(userId);
  const [itemList, setItemList] = useState<UnsureItem[]>(items);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const supabase = createClient();

  // Remove optimistically; put the item back if the write fails.
  async function resolve(id: string, request: () => PromiseLike<DbResult>, errorMsg: string) {
    const previous = itemList;
    setItemList((prev) => prev.filter((item) => item.id !== id));
    const res = await runMutation({ request, revalidateKeys: [`tasks:${userId}`], errorMsg });
    if (!res.ok) setItemList(previous);
  }

  function handleAccept(id: string) {
    return resolve(
      id,
      () => supabase.from("tasks").update({ is_unsure: false, status: "todo" }).eq("id", id).select("id"),
      "Couldn't accept item"
    );
  }

  function handleMoveToProject(id: string, projectId: string) {
    setOpenDropdown(null);
    return resolve(
      id,
      () =>
        supabase
          .from("tasks")
          .update({ project_id: projectId, is_unsure: false, status: "todo" })
          .eq("id", id)
          .select("id"),
      "Couldn't move item"
    );
  }

  function handleDiscard(id: string) {
    return resolve(id, () => supabase.from("tasks").delete().eq("id", id).select("id"), "Couldn't discard item");
  }

  return (
    <div className="w-full max-w-[1200px] mx-auto px-margin-mobile md:px-margin-desktop py-md">
      {/* Header */}
      <div className="flex items-center justify-between mb-lg">
        <div>
          <h2 className="font-headline-lg text-headline-lg text-foreground tracking-tight mb-xs flex items-center gap-sm">
            <AlertTriangle className="w-6 h-6 text-yellow-500" />
            Review Required
          </h2>
          <p className="font-body-md text-body-md text-muted-foreground">
            AI classified these items with low confidence. Help them find a home.
          </p>
        </div>
        <div className="font-mono text-mono text-muted-foreground bg-surface-container-low px-sm py-xs border border-outline-variant rounded">
          {itemList.length} items
        </div>
      </div>

      {/* Items */}
      {itemList.length === 0 ? (
        <div className="surface-1 rounded-lg p-lg text-center">
          <p className="text-muted-foreground font-body-md text-body-md">
            Nothing to review. You&apos;re all caught up.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-gutter">
          {itemList.map((item) => (
            <div
              key={item.id}
              className="surface-1 rounded-lg p-md flex flex-col gap-md hover:border-outline transition-colors"
            >
              {/* Source & Confidence */}
              <div className="flex items-center justify-between">
                <span className="font-label-md text-label-md text-muted-foreground uppercase tracking-wider text-[10px]">
                  Brain Dump
                </span>
                <span className="font-mono text-mono text-muted-foreground text-[11px]">
                  {new Date(item.created_at).toLocaleDateString()}
                </span>
              </div>

              {/* Raw Text */}
              <p className="font-body-lg text-body-lg text-foreground">
                &ldquo;{item.title}&rdquo;
              </p>

              {/* AI Suggestion */}
              <div className="flex items-center gap-sm text-muted-foreground">
                <span className="font-label-md text-label-md">Type:</span>
                <span className="font-label-md text-label-md text-primary bg-primary-container/10 px-xs py-[2px] rounded border border-primary-container/20">
                  Task
                </span>
              </div>

              {/* Actions */}
              <div className="flex items-center gap-sm pt-sm border-t border-outline-variant">
                <button
                  onClick={() => handleAccept(item.id)}
                  className="flex items-center gap-xs px-sm py-xs rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98]"
                >
                  <Check className="w-4 h-4" />
                  Accept
                </button>

                {/* Move to Project Dropdown */}
                <div className="relative">
                  <button
                    onClick={() => setOpenDropdown(openDropdown === item.id ? null : item.id)}
                    className="flex items-center gap-xs px-sm py-xs rounded border border-outline-variant text-muted-foreground hover:text-foreground hover:bg-surface-container-high font-label-md text-label-md transition-colors active:scale-[0.98]"
                  >
                    <Folder className="w-4 h-4" />
                    Move to Project
                    <ChevronDown className="w-3 h-3" />
                  </button>
                  {openDropdown === item.id && (
                    <div className="absolute top-full left-0 mt-1 w-56 bg-surface-container-low border border-outline-variant rounded-lg shadow-cmdk z-10 py-xs animate-scale-in">
                      {projects.length === 0 ? (
                        <p className="px-sm py-xs text-muted-foreground font-body-md text-body-md text-sm">
                          No projects yet
                        </p>
                      ) : (
                        projects.map((project) => (
                          <button
                            key={project.id}
                            onClick={() => handleMoveToProject(item.id, project.id)}
                            className="w-full flex items-center gap-sm px-sm py-xs hover:bg-surface-container-high transition-colors text-left font-body-md text-body-md text-foreground"
                          >
                            <Folder className="w-4 h-4 text-muted-foreground shrink-0" />
                            <span className="truncate">{project.title}</span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>

                <button
                  onClick={() => handleDiscard(item.id)}
                  className="flex items-center gap-xs px-sm py-xs rounded border border-outline-variant text-muted-foreground hover:text-destructive hover:bg-destructive/10 font-label-md text-label-md transition-colors active:scale-[0.98] ml-auto"
                >
                  <X className="w-4 h-4" />
                  Discard
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
