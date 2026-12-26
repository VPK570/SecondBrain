"use client";

import { useEffect, useState } from "react";
import { Bell, Loader2 } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useUser } from "@/lib/session";
import { createClient } from "@/lib/supabase/client";
import { toast } from "@/lib/toast";
import { currentSubscription, disablePush, enablePush, needsHomeScreenInstall, pushSupported } from "@/lib/push/client";

interface Prefs {
  brief_push: boolean;
  brief_time: string;
  habit_nudge_time: string | null;
  reminder_lead_minutes: number;
  quiet_start: string | null;
  quiet_end: string | null;
}

const DEFAULT_PREFS: Prefs = {
  brief_push: true,
  brief_time: "08:00",
  habit_nudge_time: "20:00",
  reminder_lead_minutes: 10,
  quiet_start: null,
  quiet_end: null,
};

const LEAD_OPTIONS = [0, 5, 10, 15, 30, 60, 120];
const hhmm = (v: string | null) => (v ? v.slice(0, 5) : "");

export function NotificationSettings() {
  const user = useUser();
  const supabase = createClient();
  const [supported, setSupported] = useState(true);
  const [iosHint, setIosHint] = useState(false);
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [prefs, setPrefs] = useState<Prefs>(DEFAULT_PREFS);

  useEffect(() => {
    setSupported(pushSupported());
    setIosHint(needsHomeScreenInstall());
    currentSubscription().then((s) => setEnabled(!!s));
    supabase
      .from("user_settings")
      .select("brief_push, brief_time, habit_nudge_time, reminder_lead_minutes, quiet_start, quiet_end")
      .maybeSingle()
      .then(({ data }) => {
        if (data) setPrefs({ ...DEFAULT_PREFS, ...(data as Partial<Prefs>) });
      });
  }, [supabase]);

  async function toggle() {
    setBusy(true);
    try {
      if (enabled) {
        await disablePush();
        setEnabled(false);
      } else {
        await enablePush();
        setEnabled(true);
        toast.success("Notifications on for this device");
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't change notifications.");
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    setBusy(true);
    const res = await apiFetch("/api/push/test", { method: "POST" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const body = res ? await res.json().catch(() => ({})) : {};
      toast.error(body.error ?? "Test notification failed.");
    }
  }

  async function save(patch: Partial<Prefs>) {
    const previous = prefs;
    setPrefs({ ...prefs, ...patch });
    const { data, error } = await supabase
      .from("user_settings")
      .upsert({ user_id: user.id, ...patch }, { onConflict: "user_id" })
      .select("user_id");
    if (error || !data?.length) {
      setPrefs(previous);
      toast.error("Couldn't save notification settings. Did you run migration 015?");
    }
  }

  const field = "rounded bg-surface-container-high px-2 py-1 font-body-md text-body-md text-foreground";

  return (
    <div className="surface-1 overflow-hidden rounded-lg">
      <div className="border-b border-outline-variant bg-surface-container-low px-md py-sm">
        <h3 className="font-headline-md text-headline-md font-medium text-foreground">Notifications</h3>
      </div>

      <div className="flex items-center gap-md px-md py-sm">
        <Bell className="h-5 w-5 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <p className="font-body-md text-body-md text-foreground">Push on this device</p>
          <p className="font-label-md text-label-md text-muted-foreground">
            {!supported
              ? "This browser doesn't support push notifications."
              : iosHint
                ? "On iPhone, add Second Brain to your Home Screen first, then open it from there."
                : "Task reminders, the morning brief and habit nudges."}
          </p>
        </div>
        {enabled === null && supported ? (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        ) : (
          supported &&
          !iosHint && (
            <div className="flex items-center gap-sm">
              {enabled && (
                <button
                  onClick={sendTest}
                  disabled={busy}
                  className="rounded px-sm py-[2px] font-label-md text-label-md text-primary hover:bg-primary/10 disabled:opacity-50"
                >
                  Send test
                </button>
              )}
              <button
                onClick={toggle}
                disabled={busy}
                className={`rounded px-sm py-[2px] font-label-md text-label-md transition-colors disabled:opacity-50 ${
                  enabled
                    ? "bg-destructive/10 text-destructive hover:bg-destructive/20"
                    : "bg-primary/10 text-primary hover:bg-primary/20"
                }`}
              >
                {busy ? "…" : enabled ? "Turn off" : "Turn on"}
              </button>
            </div>
          )
        )}
      </div>

      {enabled && (
        <div className="flex flex-col gap-sm border-t border-outline-variant/50 px-md py-sm font-body-md text-body-md text-foreground">
          <label className="flex items-center justify-between gap-sm">
            <span>Remind me before timed tasks</span>
            <select
              className={field}
              value={prefs.reminder_lead_minutes}
              onChange={(e) => save({ reminder_lead_minutes: Number(e.target.value) })}
            >
              {LEAD_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m === 0 ? "At the time" : m < 60 ? `${m} min` : `${m / 60} h`}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center justify-between gap-sm">
            <span className="flex items-center gap-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={prefs.brief_push}
                onChange={(e) => save({ brief_push: e.target.checked })}
              />
              Morning brief at
            </span>
            <input
              type="time"
              className={field}
              value={hhmm(prefs.brief_time)}
              disabled={!prefs.brief_push}
              onChange={(e) => e.target.value && save({ brief_time: e.target.value })}
            />
          </label>

          <label className="flex items-center justify-between gap-sm">
            <span className="flex items-center gap-sm">
              <input
                type="checkbox"
                className="h-4 w-4 accent-primary"
                checked={prefs.habit_nudge_time !== null}
                onChange={(e) => save({ habit_nudge_time: e.target.checked ? "20:00" : null })}
              />
              Habit nudge at
            </span>
            <input
              type="time"
              className={field}
              value={hhmm(prefs.habit_nudge_time)}
              disabled={prefs.habit_nudge_time === null}
              onChange={(e) => e.target.value && save({ habit_nudge_time: e.target.value })}
            />
          </label>

          <div className="flex items-center justify-between gap-sm">
            <span>Quiet hours</span>
            <span className="flex items-center gap-1">
              <input
                type="time"
                aria-label="Quiet hours start"
                className={field}
                value={hhmm(prefs.quiet_start)}
                onChange={(e) => save({ quiet_start: e.target.value || null })}
              />
              <span className="text-muted-foreground">–</span>
              <input
                type="time"
                aria-label="Quiet hours end"
                className={field}
                value={hhmm(prefs.quiet_end)}
                onChange={(e) => save({ quiet_end: e.target.value || null })}
              />
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
