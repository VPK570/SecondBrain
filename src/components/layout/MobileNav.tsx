"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Plus, SlidersHorizontal } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  isNavItemActive,
  mobileMoreItems,
  mobileNavItems,
  type NavItem,
} from "@/lib/navConfig";
import { useInboxItems } from "@/lib/queries";
import { CaptureSheet, OPEN_CAPTURE_EVENT } from "./CaptureSheet";
import { usePendingCaptures } from "@/lib/offline/usePendingCaptures";

const controlClass =
  "relative flex min-h-[44px] min-w-[56px] flex-col items-center justify-center gap-1 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg";

function MobileNavLink({ item, isActive }: { item: NavItem; isActive: boolean }) {
  return (
    <Link
      href={item.href}
      aria-current={isActive ? "page" : undefined}
      className={`${controlClass} ${
        isActive
          ? "text-primary font-semibold"
          : "text-on-surface-variant hover:text-foreground"
      }`}
    >
      <item.icon className="h-6 w-6" strokeWidth={isActive ? 2.4 : 1.8} />
      <span className="text-label-sm font-label-sm tracking-wide">{item.label}</span>
      {isActive && (
        <span
          data-testid="mobile-nav-active-indicator"
          aria-hidden="true"
          className="absolute bottom-0 h-[3px] w-6 rounded-full bg-primary"
        />
      )}
    </Link>
  );
}

export function MobileNav() {
  const pathname = usePathname();
  const [captureOpen, setCaptureOpen] = useState(false);
  const pendingCaptures = usePendingCaptures();
  const [userId, setUserId] = useState<string | undefined>();
  const closeCapture = useCallback(() => setCaptureOpen(false), []);

  useEffect(() => {
    createClient()
      .auth.getUser()
      .then(({ data: { user } }) => setUserId(user?.id));
  }, []);

  // Open capture from the PWA "Quick capture" shortcut (/?capture=1) or from
  // anywhere in the app via window.dispatchEvent(new Event(OPEN_CAPTURE_EVENT)).
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("capture") === "1") {
      setCaptureOpen(true);
      url.searchParams.delete("capture");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
    const open = () => setCaptureOpen(true);
    window.addEventListener(OPEN_CAPTURE_EVENT, open);
    return () => window.removeEventListener(OPEN_CAPTURE_EVENT, open);
  }, []);

  const { items } = useInboxItems(userId);
  const inboxCount = items.filter((item) => item.state === "inbox").length;
  const moreActive =
    pathname === "/more" ||
    mobileMoreItems.some((item) => isNavItemActive(pathname, item.href));

  const [today, inbox, plans] = mobileNavItems;

  return (
    <>
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 border-t border-outline-variant/60 bg-surface/85 pb-safe shadow-nav backdrop-blur-xl md:hidden"
      >
        <div className="relative flex h-20 items-center justify-around px-xs">
          <MobileNavLink item={today} isActive={isNavItemActive(pathname, today.href)} />

          <Link
            href={inbox.href}
            aria-current={isNavItemActive(pathname, inbox.href) ? "page" : undefined}
            className={`${controlClass} ${
              isNavItemActive(pathname, inbox.href)
                ? "text-primary font-semibold"
                : "text-on-surface-variant hover:text-foreground"
            }`}
          >
            <span className="relative flex items-center justify-center">
              <inbox.icon
                className="h-6 w-6"
                strokeWidth={isNavItemActive(pathname, inbox.href) ? 2.4 : 1.8}
              />
              {inboxCount > 0 && (
                <span
                  aria-label={`${inboxCount} items to process`}
                  className="absolute -right-1 -top-0.5 h-2 w-2 rounded-full bg-secondary ring-2 ring-surface"
                />
              )}
            </span>
            <span className="text-label-sm font-label-sm tracking-wide">{inbox.label}</span>
            {isNavItemActive(pathname, inbox.href) && (
              <span
                data-testid="mobile-nav-active-indicator"
                aria-hidden="true"
                className="absolute bottom-0 h-[3px] w-6 rounded-full bg-primary"
              />
            )}
          </Link>

          <div className="relative -top-5 flex flex-col items-center">
            <button
              type="button"
              onClick={() => setCaptureOpen(true)}
              aria-label="Capture"
              aria-haspopup="dialog"
              aria-expanded={captureOpen}
              className="relative flex h-14 w-14 items-center justify-center rounded-full bg-primary-container text-on-primary-container shadow-fab transition-all hover:bg-primary active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            >
              <Plus className="h-7 w-7" strokeWidth={2.6} />
              {pendingCaptures > 0 && (
                <span
                  className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-secondary px-1 text-label-sm font-label-sm font-bold text-on-secondary ring-2 ring-surface"
                  title={`${pendingCaptures} waiting to sync`}
                >
                  <span className="sr-only">{pendingCaptures} captures waiting to sync</span>
                  <span aria-hidden>{pendingCaptures}</span>
                </span>
              )}
            </button>
            <span className="mt-1.5 text-label-sm font-label-sm font-medium text-on-surface-variant">
              Capture
            </span>
          </div>

          <MobileNavLink item={plans} isActive={isNavItemActive(pathname, plans.href)} />

          <Link
            href="/more"
            aria-current={pathname === "/more" ? "page" : undefined}
            className={`${controlClass} ${
              moreActive
                ? "text-primary font-semibold"
                : "text-on-surface-variant hover:text-foreground"
            }`}
          >
            <SlidersHorizontal
              className="h-6 w-6"
              strokeWidth={moreActive ? 2.4 : 1.8}
            />
            <span className="text-label-sm font-label-sm tracking-wide">More</span>
            {moreActive && (
              <span
                data-testid="mobile-more-active-indicator"
                aria-hidden="true"
                className="absolute bottom-0 h-[3px] w-6 rounded-full bg-primary"
              />
            )}
          </Link>
        </div>
      </nav>

      <CaptureSheet open={captureOpen} onClose={closeCapture} />
    </>
  );
}
