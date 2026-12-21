"use client";

import { useState, useEffect } from "react";
import type { ReactNode } from "react";
import { SWRConfig } from "swr";
import { Sidebar } from "@/components/layout/Sidebar";
import { MobileNav } from "@/components/layout/MobileNav";
import { TopBar } from "@/components/layout/TopBar";
import { CommandPalette } from "@/components/shared/CommandPalette";
import { Toaster } from "@/components/shared/Toast";
import { OfflineSync } from "@/components/shared/OfflineSync";

export default function DashboardLayout({ children }: { children: ReactNode }) {
  const [cmdOpen, setCmdOpen] = useState(false);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  return (
    <SWRConfig
      value={{
        revalidateOnFocus: true,
        dedupingInterval: 5000,
        keepPreviousData: true,
        focusThrottleInterval: 10000,
      }}
    >
      <div className="flex h-screen overflow-hidden">
        <Sidebar />
        <div className="flex-1 flex flex-col h-screen overflow-hidden relative">
          <TopBar onSearchClick={() => setCmdOpen(true)} />
          <main className="flex-1 overflow-y-auto pb-nav md:pb-0">
            {children}
          </main>
        </div>
        <MobileNav />
        <CommandPalette open={cmdOpen} onOpen={() => setCmdOpen(true)} onClose={() => setCmdOpen(false)} />
        <Toaster />
        <OfflineSync />
      </div>
    </SWRConfig>
  );
}
