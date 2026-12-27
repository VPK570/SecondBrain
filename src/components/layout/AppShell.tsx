"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { SWRConfig } from "swr";
import { PhoneSync } from "@/components/PhoneSync";
import { CommandPalette } from "@/components/shared/CommandPalette";
import { KeepForOffline } from "@/components/shared/KeepForOffline";
import { OfflineSync } from "@/components/shared/OfflineSync";
import { Toaster } from "@/components/shared/Toast";
import { ZenHost } from "@/components/zen/ZenHost";
import { CaptureSheet } from "./CaptureSheet";
import { MobileNav } from "./MobileNav";
import { Sidebar } from "./Sidebar";
import { CaptureContext, SearchContext } from "./shell-context";

export { useCapture, useSearch } from "./shell-context";

const swrOptions = {
  revalidateOnFocus: true,
  dedupingInterval: 5000,
  // Off, or a list would show the rows of the previous project or day while loading.
  keepPreviousData: false,
  focusThrottleInterval: 10000,
};

/** Everything around a signed-in page: menus, search, the capture sheet and messages. */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const mainRef = useRef<HTMLElement>(null);
  const [captureOpen, setCaptureOpen] = useState(false);
  const [captureText, setCaptureText] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);

  const openCapture = useCallback((initialText = "") => {
    setCaptureText(initialText);
    setCaptureOpen(true);
  }, []);
  const closeCapture = useCallback(() => setCaptureOpen(false), []);
  const openSearch = useCallback(() => setSearchOpen(true), []);
  const closeSearch = useCallback(() => setSearchOpen(false), []);
  const capture = useMemo(() => ({ open: openCapture }), [openCapture]);
  const search = useMemo(() => ({ open: openSearch }), [openSearch]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      setSearchOpen((open) => !open);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Phones that installed the app earlier still have a "Quick capture" shortcut to /?capture=1.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("capture") !== "1") return;
    url.searchParams.delete("capture");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    openCapture();
  }, [openCapture]);

  // A quick step up when the page changes. The class is set by hand because
  // React would not restart the animation, and must not remount the page.
  const firstPage = useRef(true);
  useEffect(() => {
    if (firstPage.current) {
      firstPage.current = false;
      return;
    }
    const main = mainRef.current;
    if (!main) return;
    main.classList.add("view-in");
    const timer = setTimeout(() => main.classList.remove("view-in"), 260);
    return () => {
      clearTimeout(timer);
      main.classList.remove("view-in");
    };
  }, [pathname]);

  return (
    <SWRConfig value={swrOptions}>
      <CaptureContext.Provider value={capture}>
        <SearchContext.Provider value={search}>
          <div className="flex h-dvh overflow-hidden bg-bg pt-safe text-ink">
            <Sidebar />
            <div className="flex min-w-0 flex-1 flex-col">
              <main ref={mainRef} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {children}
              </main>
              <MobileNav />
            </div>
          </div>
          <CaptureSheet open={captureOpen} onClose={closeCapture} initialText={captureText} />
          <CommandPalette open={searchOpen} onClose={closeSearch} />
          <ZenHost />
          <Toaster />
          <OfflineSync />
          <KeepForOffline />
          <PhoneSync />
        </SearchContext.Provider>
      </CaptureContext.Provider>
    </SWRConfig>
  );
}
