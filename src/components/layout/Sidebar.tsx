"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { Plus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { runMutation } from "@/lib/mutate";
import { navItems, footerItems, isNavItemActive } from "@/lib/navConfig";

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [userName, setUserName] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [showDialog, setShowDialog] = useState(false);
  const [newProjectTitle, setNewProjectTitle] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        setUserEmail(user.email ?? null);
        setUserId(user.id);
        setUserName(
          user.user_metadata?.full_name ??
            user.user_metadata?.name ??
            user.email?.split("@")[0] ??
            null
        );
      }
    });
  }, []);

  async function handleCreateProject(e: React.FormEvent) {
    e.preventDefault();
    if (!newProjectTitle.trim() || !userId) return;
    setCreating(true);
    const supabase = createClient();
    const uid = userId;
    const res = await runMutation<unknown, { id: string }>({
      request: () => supabase.from("projects").insert({ title: newProjectTitle.trim(), user_id: uid }).select("id").single(),
      revalidateKeys: [`projects:${uid}`],
      errorMsg: "Couldn't create project",
    });
    setCreating(false);
    if (res.ok && res.data) {
      setNewProjectTitle("");
      setShowDialog(false);
      router.push(`/projects/${res.data.id}`);
    }
  }

  return (
    <>
      <aside className="hidden md:flex flex-col h-screen w-64 border-r border-outline-variant bg-surface-container-low shrink-0 p-md">
        {/* Brand */}
        <div className="flex items-center gap-sm mb-lg">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-container text-on-primary-container">
            <span className="font-headline-sm text-headline-sm font-bold">SB</span>
          </div>
          <div>
            <h1 className="font-headline-md text-headline-md font-semibold text-foreground leading-tight tracking-tight">
              {userName ?? "Second Brain"}
            </h1>
            <p className="font-label-md text-label-md text-muted-foreground">
              {userEmail ?? "Deep Work Mode"}
            </p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex flex-1 flex-col gap-xs overflow-y-auto no-scrollbar">
          {navItems.map((item) => {
            const isActive = isNavItemActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-md rounded-lg px-sm py-[10px] font-body-md text-body-md transition-all duration-200 active:scale-[0.98] ${
                  isActive
                    ? "bg-primary-container/20 font-medium text-primary"
                    : "text-muted-foreground hover:bg-surface-container-high hover:text-foreground"
                }`}
              >
                <item.icon className="w-5 h-5" />
                <span>{item.label}</span>
              </Link>
            );
          })}

          <button
            onClick={() => setShowDialog(true)}
            className="mt-md flex w-full items-center justify-center gap-sm rounded-lg bg-primary-container px-md py-sm font-medium text-on-primary-container transition-colors hover:bg-primary active:scale-[0.98]"
          >
            <Plus className="w-4 h-4" />
            Add Project
          </button>
        </nav>

        {/* Footer */}
        <div className="mt-auto flex flex-col gap-xs pt-md border-t border-outline-variant">
          {footerItems.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="flex items-center gap-md rounded-lg px-sm py-[10px] font-body-md text-body-md text-muted-foreground transition-colors duration-200 hover:bg-surface-container-high hover:text-foreground active:scale-[0.98]"
            >
              <item.icon className="w-5 h-5" />
              <span>{item.label}</span>
            </Link>
          ))}
        </div>
      </aside>

      {/* Add Project Dialog */}
      {showDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowDialog(false)} />
          <div className="relative w-full max-w-sm bg-surface-container-low border border-outline-variant rounded-xl p-lg shadow-cmdk animate-scale-in">
            <div className="flex items-center justify-between mb-md">
              <h3 className="font-headline-md text-headline-md text-foreground">New Project</h3>
              <button onClick={() => setShowDialog(false)} className="text-muted-foreground hover:text-foreground">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateProject}>
              <input
                autoFocus
                value={newProjectTitle}
                onChange={(e) => setNewProjectTitle(e.target.value)}
                placeholder="Project name"
                className="w-full bg-surface border border-outline-variant rounded px-sm py-sm font-body-md text-body-md text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary transition-colors mb-md"
              />
              <div className="flex justify-end gap-sm">
                <button
                  type="button"
                  onClick={() => setShowDialog(false)}
                  className="px-sm py-xs rounded border border-outline-variant text-muted-foreground hover:text-foreground font-label-md text-label-md transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newProjectTitle.trim() || creating}
                  className="px-sm py-xs rounded bg-primary-container text-on-primary-container font-label-md text-label-md hover:brightness-110 transition-all active:scale-[0.98] disabled:opacity-50"
                >
                  {creating ? "Creating..." : "Create"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
