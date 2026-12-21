"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { User, Palette, LogOut, ChevronRight, Calendar, Loader2, Download } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { toast } from "@/lib/toast";
import { CalendarPicker } from "./CalendarPicker";
import { NotificationSettings } from "./NotificationSettings";
import { clearUserCaches } from "@/components/shared/SwCleanup";

const CALENDAR_ERRORS: Record<string, string> = {
  missing_code: "Google didn't return an authorization code.",
  invalid_state: "Calendar connection expired or was tampered with. Try again.",
  token_exchange_failed: "Couldn't exchange the Google authorization code.",
  no_refresh_token: "Google didn't grant offline access. Remove the app at myaccount.google.com/permissions and retry.",
  db_save_failed: "Couldn't save the calendar connection.",
};

const sections = [
  {
    title: "Account",
    items: [
      { icon: User, label: "Profile", description: "Manage your account details" },
      { icon: Palette, label: "Appearance", description: "Theme and display settings" },
    ],
  },
];

export default function SettingsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supabase = createClient();
  const [calendarConnected, setCalendarConnected] = useState(false);
  const [calendarLoading, setCalendarLoading] = useState(true);
  const [disconnecting, setDisconnecting] = useState(false);

  useEffect(() => {
    async function checkCalendar() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("user_settings")
        .select("google_calendar_connected")
        .eq("user_id", user.id)
        .single();
      setCalendarConnected(data?.google_calendar_connected ?? false);
      setCalendarLoading(false);
    }
    checkCalendar();
  }, [supabase]);

  useEffect(() => {
    if (searchParams.get("connected") === "true") {
      setCalendarConnected(true);
      toast.success("Google Calendar connected");
      router.replace("/settings");
    }
    const err = searchParams.get("error");
    if (err) {
      toast.error(CALENDAR_ERRORS[err] ?? `Calendar error: ${err}`);
      router.replace("/settings");
    }
  }, [searchParams, router]);

  async function handleDisconnect() {
    setDisconnecting(true);
    const res = await fetch("/api/google-calendar/disconnect", { method: "POST" }).catch(() => null);
    setDisconnecting(false);
    if (!res?.ok) {
      toast.error("Couldn't disconnect Google Calendar. Try again.");
      return;
    }
    setCalendarConnected(false);
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    await clearUserCaches();
    router.push("/login");
  }

  return (
    <div className="w-full max-w-[1200px] mx-auto px-margin-mobile md:px-margin-desktop py-md">
      <div className="mb-lg">
        <h2 className="font-headline-lg text-headline-lg text-foreground tracking-tight mb-xs">
          Settings
        </h2>
        <p className="font-body-md text-body-md text-muted-foreground">
          Configure your Second Brain experience.
        </p>
      </div>

      <div className="flex flex-col gap-gutter max-w-2xl">
        {sections.map((section) => (
          <div key={section.title} className="surface-1 rounded-lg overflow-hidden">
            <div className="px-md py-sm border-b border-outline-variant bg-surface-container-low">
              <h3 className="font-headline-md text-headline-md text-foreground font-medium">
                {section.title}
              </h3>
            </div>
            <div className="flex flex-col">
              {section.items.map((item) => (
                <button
                  key={item.label}
                  className="flex items-center gap-md px-md py-sm hover:bg-surface-container-high transition-colors text-left border-b border-outline-variant/50 last:border-b-0"
                >
                  <item.icon className="w-5 h-5 text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="font-body-md text-body-md text-foreground">
                      {item.label}
                    </p>
                    <p className="font-label-md text-label-md text-muted-foreground">
                      {item.description}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-muted-foreground shrink-0" />
                </button>
              ))}
            </div>
          </div>
        ))}

        <NotificationSettings />

        {/* Integrations */}
        <div className="surface-1 rounded-lg overflow-hidden">
          <div className="px-md py-sm border-b border-outline-variant bg-surface-container-low">
            <h3 className="font-headline-md text-headline-md text-foreground font-medium">
              Integrations
            </h3>
          </div>
          <div className="flex flex-col">
            <div className="flex items-center gap-md px-md py-sm">
              <Calendar className="w-5 h-5 text-muted-foreground shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="font-body-md text-body-md text-foreground">
                  Google Calendar
                </p>
                <p className="font-label-md text-label-md text-muted-foreground">
                  Sync tasks to Google Calendar and show your events on Today
                </p>
              </div>
              {calendarLoading ? (
                <Loader2 className="w-4 h-4 text-muted-foreground animate-spin shrink-0" />
              ) : calendarConnected ? (
                <div className="flex items-center gap-sm">
                  <span className="font-label-md text-label-md px-xs py-[2px] rounded bg-primary-container/10 text-primary">
                    Connected
                  </span>
                  <button
                    onClick={handleDisconnect}
                    disabled={disconnecting}
                    className="font-label-md text-label-md px-sm py-[2px] rounded bg-destructive/10 text-destructive hover:bg-destructive/20 transition-colors disabled:opacity-50"
                  >
                    {disconnecting ? "Disconnecting..." : "Disconnect"}
                  </button>
                </div>
              ) : (
                <a
                  href="/api/google-calendar/auth"
                  className="font-label-md text-label-md px-sm py-[2px] rounded bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                >
                  Connect
                </a>
              )}
            </div>
            {calendarConnected && !calendarLoading && <CalendarPicker />}
          </div>
        </div>

        {/* Data */}
        <div className="surface-1 rounded-lg overflow-hidden">
          <div className="px-md py-sm border-b border-outline-variant bg-surface-container-low">
            <h3 className="font-headline-md text-headline-md text-foreground font-medium">
              Your data
            </h3>
          </div>
          <a
            href="/api/export"
            download
            className="flex items-center gap-md px-md py-sm hover:bg-surface-container-high transition-colors"
          >
            <Download className="w-5 h-5 text-muted-foreground shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="font-body-md text-body-md text-foreground">Export all data</p>
              <p className="font-label-md text-label-md text-muted-foreground">
                Download everything as a JSON file
              </p>
            </div>
          </a>
        </div>

        {/* Danger Zone */}
        <div className="surface-1 rounded-lg overflow-hidden border-destructive/30">
          <div className="px-md py-sm border-b border-outline-variant bg-surface-container-low">
            <h3 className="font-headline-md text-headline-md text-destructive font-medium">
              Danger Zone
            </h3>
          </div>
          <button
            onClick={handleSignOut}
            className="flex items-center gap-md px-md py-sm hover:bg-destructive/10 transition-colors text-left w-full"
          >
            <LogOut className="w-5 h-5 text-destructive shrink-0" />
            <div className="flex-1 min-w-0">
              <p className="font-body-md text-body-md text-foreground">Sign Out</p>
              <p className="font-label-md text-label-md text-muted-foreground">
                Log out of your account
              </p>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
