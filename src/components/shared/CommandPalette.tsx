"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Search, Folder, CheckSquare, Inbox } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { runMutation } from "@/lib/mutate";
import { createTask } from "@/lib/taskActions";
import { toast } from "@/lib/toast";
import { useProjects } from "@/lib/queries";

// ponytail: user_id fetched from auth for RLS compliance

interface CommandPaletteProps {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}

interface SearchResult {
  id: string;
  title: string;
  type: "task" | "project" | "inbox";
  status?: string;
}

export function CommandPalette({ open, onOpen, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [quickAction, setQuickAction] = useState<string | null>(null);
  const [actionInput, setActionInput] = useState("");
  const [actionLoading, setActionLoading] = useState(false);
  const [actionDueDate, setActionDueDate] = useState("");
  const [actionProject, setActionProject] = useState("");
  const [projects, setProjects] = useState<{ id: string; title: string }[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const supabase = createClient();
  const [userId, setUserId] = useState<string | null>(null);
  const { projects: cachedProjects } = useProjects(userId ?? undefined);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
      setQuery("");
      setResults([]);
      setQuickAction(null);
      setActionInput("");
      setActionDueDate("");
      setActionProject(localStorage.getItem("last_project_id") ?? "");
      supabase.auth.getUser().then(({ data: { user } }) => {
        if (user) setUserId(user.id);
      });
    }
  }, [open, supabase]);

  useEffect(() => {
    if (cachedProjects.length) setProjects(cachedProjects.map((p) => ({ id: p.id, title: p.title })));
  }, [cachedProjects]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        if (open) onClose();
        else onOpen();
      }
      if (e.key === "Escape" && open) {
        onClose();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [open, onOpen, onClose]);

  const search = useCallback(async (q: string) => {
    if (!q.trim()) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const pattern = `%${q}%`;
    const [tasks, projects, inbox] = await Promise.all([
      supabase.from("tasks").select("id, title, status").ilike("title", pattern).limit(5),
      supabase.from("projects").select("id, title").ilike("title", pattern).limit(5),
      supabase.from("inbox_items").select("id, body").ilike("body", pattern).limit(5),
    ]);
    const items: SearchResult[] = [
      ...(tasks.data?.map((t) => ({ id: t.id, title: t.title, type: "task" as const, status: t.status })) ?? []),
      ...(projects.data?.map((p) => ({ id: p.id, title: p.title, type: "project" as const })) ?? []),
      ...(inbox.data?.map((d) => ({ id: d.id, title: d.body.slice(0, 80), type: "inbox" as const })) ?? []),
    ];
    setResults(items);
    setSearching(false);
  }, [supabase]);

  useEffect(() => {
    const timer = setTimeout(() => search(query), 300);
    return () => clearTimeout(timer);
  }, [query, search]);

  function handleResultClick(result: SearchResult) {
    onClose();
    if (result.type === "task") router.push("/today");
    else if (result.type === "project") router.push(`/projects/${result.id}`);
    else router.push("/");
  }

  async function handleQuickAction(action: string) {
    setQuickAction(action);
    setActionInput("");
    setTimeout(() => {
      const input = document.getElementById("quick-action-input");
      input?.focus();
    }, 50);
  }

  async function submitQuickAction(e: React.FormEvent) {
    e.preventDefault();
    if (!actionInput.trim()) return;
    setActionLoading(true);

    if (!userId) {
      toast.error("You need to sign in first.");
      setActionLoading(false);
      return;
    }

    if (quickAction === "new-task") {
      const created = await createTask(
        userId,
        { title: actionInput.trim(), due_date: actionDueDate || null, project_id: actionProject || null },
        { successMsg: "Task added" }
      );
      if (created) {
        if (actionProject) localStorage.setItem("last_project_id", actionProject);
        onClose();
        router.push("/today");
      }
    } else if (quickAction === "new-project") {
      const res = await runMutation<unknown, { id: string }>({
        request: () => supabase.from("projects").insert({ title: actionInput.trim(), user_id: userId }).select("id").single(),
        revalidateKeys: [`projects:${userId}`],
        errorMsg: "Couldn't create project",
      });
      if (res.ok && res.data) {
        onClose();
        router.push(`/projects/${res.data.id}`);
      }
    } else if (quickAction === "quick-capture") {
      const res = await runMutation({
        request: () =>
          supabase
            .from("inbox_items")
            .insert({ body: actionInput.trim(), source: "typed", state: "inbox", user_id: userId })
            .select("id"),
        revalidateKeys: [`inbox_items:${userId}`],
        successMsg: "Captured to Inbox",
        errorMsg: "Couldn't capture",
      });
      if (res.ok) {
        onClose();
        router.push("/");
      }
    }

    setActionLoading(false);
  }

  const typeIcons = {
    task: CheckSquare,
    project: Folder,
    inbox: Inbox,
  };

  const typeLabels = {
    task: "Task",
    project: "Project",
    inbox: "Inbox Item",
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh]">
      <div
        className="absolute inset-0 bg-background/80 backdrop-blur-sm animate-fade-in"
        onClick={onClose}
      />
      <div className="relative w-full max-w-xl bg-surface-container-low border border-outline-variant rounded-xl shadow-cmdk overflow-hidden flex flex-col animate-scale-in">
        {/* Search Input */}
        <div className="flex items-center px-md border-b border-outline-variant relative focus-within:bg-surface-container-high transition-colors">
          <div className="absolute left-0 top-0 bottom-0 w-[2px] bg-primary-container hidden focus-within:block" />
          <Search className="w-4 h-4 text-muted-foreground mr-sm shrink-0" />
          <input
            ref={inputRef}
            className="flex-1 bg-transparent border-none text-foreground font-body-lg py-md focus:ring-0 placeholder:text-muted-foreground/50 outline-none"
            placeholder="Search your second brain..."
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            onClick={onClose}
            className="font-mono text-mono text-[#888888] bg-surface-container px-xs py-[2px] rounded border border-outline-variant text-[10px] shrink-0"
          >
            ESC
          </button>
        </div>

        {/* Quick Action Input */}
        {quickAction && (
          <form onSubmit={submitQuickAction} className="px-md py-sm border-b border-outline-variant bg-surface-container-high">
            <p className="font-label-md text-label-md text-muted-foreground mb-xs">
              {quickAction === "new-task" && "New Task"}
              {quickAction === "new-project" && "New Project"}
              {quickAction === "quick-capture" && "Quick Capture"}
            </p>
            <div className="flex gap-sm">
              <input
                id="quick-action-input"
                value={actionInput}
                onChange={(e) => setActionInput(e.target.value)}
                placeholder={
                  quickAction === "new-task" ? "Task title..." :
                  quickAction === "new-project" ? "Project name..." :
                  "Capture a thought..."
                }
                className="flex-1 bg-surface border border-outline-variant rounded px-sm py-xs font-body-md text-body-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors"
              />
              <button
                type="submit"
                disabled={!actionInput.trim() || actionLoading}
                className="px-sm py-xs rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98] disabled:opacity-50"
              >
                {actionLoading ? "..." : "Add"}
              </button>
            </div>
            {quickAction === "new-task" && (
              <>
                <select
                  value={actionProject}
                  onChange={(e) => setActionProject(e.target.value)}
                  className="w-full bg-surface border border-outline-variant rounded px-sm py-xs font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors mt-xs"
                >
                  <option value="">No project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>
                <input
                  type="date"
                  value={actionDueDate}
                  onChange={(e) => setActionDueDate(e.target.value)}
                  className="w-full bg-surface border border-outline-variant rounded px-sm py-xs font-body-md text-body-md text-foreground focus:outline-none focus:border-primary transition-colors mt-xs"
                />
              </>
            )}
          </form>
        )}

        {/* Quick Actions (show when no query) */}
        {!query && !quickAction && (
          <div className="p-sm border-b border-outline-variant">
            <p className="font-label-md text-label-md text-muted-foreground px-sm py-xs uppercase tracking-wider">
              Quick Actions
            </p>
            <div className="flex flex-col">
              <button
                onClick={() => handleQuickAction("new-task")}
                className="flex items-center gap-sm px-sm py-xs rounded hover:bg-surface-container-high transition-colors text-left"
              >
                <CheckSquare className="w-4 h-4 text-muted-foreground" />
                <span className="font-body-md text-body-md text-foreground flex-1">New Task</span>
                <span className="font-mono text-mono text-[#888888] text-[10px]">⌘N</span>
              </button>
              <button
                onClick={() => handleQuickAction("new-project")}
                className="flex items-center gap-sm px-sm py-xs rounded hover:bg-surface-container-high transition-colors text-left"
              >
                <Folder className="w-4 h-4 text-muted-foreground" />
                <span className="font-body-md text-body-md text-foreground flex-1">New Project</span>
                <span className="font-mono text-mono text-[#888888] text-[10px]">⌘P</span>
              </button>
              <button
                onClick={() => handleQuickAction("quick-capture")}
                className="flex items-center gap-sm px-sm py-xs rounded hover:bg-surface-container-high transition-colors text-left"
              >
                <Inbox className="w-4 h-4 text-muted-foreground" />
                <span className="font-body-md text-body-md text-foreground flex-1">Quick Capture</span>
                <span className="font-mono text-mono text-[#888888] text-[10px]">⌘⇧C</span>
              </button>
            </div>
          </div>
        )}

        {/* Search Results */}
        {query && (
          <div className="max-h-[300px] overflow-y-auto">
            {searching ? (
              <div className="p-lg text-center text-muted-foreground font-body-md text-body-md">
                Searching...
              </div>
            ) : results.length === 0 ? (
              <div className="p-lg flex flex-col items-center justify-center text-center">
                <Search className="w-8 h-8 text-muted-foreground/30 mb-sm" />
                <p className="font-body-md text-body-md text-muted-foreground">
                  No results for &ldquo;{query}&rdquo;
                </p>
              </div>
            ) : (
              <div className="p-sm flex flex-col">
                {results.map((result) => {
                  const Icon = typeIcons[result.type];
                  return (
                    <button
                      key={`${result.type}-${result.id}`}
                      onClick={() => handleResultClick(result)}
                      className="flex items-center gap-sm px-sm py-xs rounded hover:bg-surface-container-high transition-colors text-left"
                    >
                      <Icon className="w-4 h-4 text-muted-foreground shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="font-body-md text-body-md text-foreground truncate">
                          {result.title}
                        </p>
                        <p className="font-label-md text-label-md text-muted-foreground">
                          {typeLabels[result.type]}
                          {result.status && ` · ${result.status}`}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* Empty state when no query and no quick action */}
        {!query && !quickAction && (
          <div className="p-lg flex flex-col items-center justify-center text-center min-h-[100px]">
            <p className="font-body-md text-body-md text-muted-foreground">
              Type to search or pick a quick action above.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
