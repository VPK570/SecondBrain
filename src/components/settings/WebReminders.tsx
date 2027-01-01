"use client";

import { useEffect, useState } from "react";
import { Button, Field, LoadState, Section } from "@/components/retro";
import { apiFetch } from "@/lib/api";
import { currentSubscription, disablePush, enablePush, needsHomeScreenInstall, pushSupported } from "@/lib/push/client";
import { createClient } from "@/lib/supabase/client";
import { toast } from "@/lib/toast";
import { leadText, numberOptions, OnOff, SettingRow } from "./parts";
import { useUserSettings } from "./useUserSettings";

const LEADS = [0, 5, 10, 15, 30, 60, 120];
const hhmm = (time: string | null) => (time ?? "").slice(0, 5);

type Device = "checking" | "unsupported" | "needs-install" | "off" | "on";

/** Whether this browser gets notifications. The Android app may have taken it off the list on the server. */
async function checkDevice(): Promise<Device> {
  if (needsHomeScreenInstall()) return "needs-install";
  if (!pushSupported()) return "unsupported";
  const sub = await currentSubscription();
  if (!sub) return "off";
  const { data, error } = await createClient().from("push_subscriptions").select("id").eq("endpoint", sub.endpoint);
  return !error && data && data.length === 0 ? "off" : "on";
}

const DEVICE_TEXT: Record<Device, string> = {
  checking: "Checking...",
  unsupported: "This browser can't show notifications.",
  "needs-install": "On iPhone, add Second Brain to your Home Screen first, then open it from there.",
  off: "Tasks, calendar events, your morning brief and habits.",
  on: "Tasks, calendar events, your morning brief and habits.",
};

/** The website's notifications. The Android app has its own, see PhoneReminders. */
export function WebReminders({ userId }: { userId: string }) {
  const state = useUserSettings(userId);
  const { settings, save } = state;
  const [device, setDevice] = useState<Device>("checking");
  const [busy, setBusy] = useState(false);
  const [onAndroid, setOnAndroid] = useState(false);

  useEffect(() => {
    let gone = false;
    setOnAndroid(/Android/.test(navigator.userAgent));
    checkDevice()
      .catch((): Device => "off")
      .then((found) => !gone && setDevice(found));
    return () => {
      gone = true;
    };
  }, []);

  async function change(on: boolean) {
    setBusy(true);
    try {
      await (on ? enablePush() : disablePush());
      setDevice(on ? "on" : "off");
    } catch (e) {
      toast.error((e as Error).message || "That didn't work. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    setBusy(true);
    const res = await apiFetch("/api/push/test", { method: "POST" }).catch(() => null);
    setBusy(false);
    if (!res?.ok) toast.error("The test didn't go out. Turn notifications off and on, then try again.");
  }

  return (
    <Section title="Notifications">
      <SettingRow title="On this device" sub={DEVICE_TEXT[device]}>
        {(device === "on" || device === "off") && (
          <OnOff label="notifications on this device" on={device === "on"} disabled={busy} onChange={(on) => void change(on)} />
        )}
      </SettingRow>
      {onAndroid && device !== "unsupported" && (
        <p className="mt-2 text-sub text-dim">
          If you use our Android app on this phone, leave this off. The app sends its own reminders.
        </p>
      )}
      {device === "on" && (
        <LoadState of={[state]} rows={3}>
          <Field
            as="select"
            label="Tasks with a time"
            className="max-w-[340px] py-4"
            value={settings.reminder_lead_minutes}
            onChange={(event) => void save({ reminder_lead_minutes: Number(event.target.value) })}
          >
            {numberOptions(LEADS, settings.reminder_lead_minutes, leadText)}
          </Field>
          {settings.google_calendar_connected && (
            <SettingRow title="Calendar events" sub="From the calendars you show here.">
              <OnOff
                label="calendar event reminders"
                on={settings.event_lead_minutes !== null}
                onChange={(on) => void save({ event_lead_minutes: on ? 10 : null })}
              />
            </SettingRow>
          )}
          {settings.google_calendar_connected && settings.event_lead_minutes !== null && (
            <Field
              as="select"
              label="Events ring"
              className="max-w-[340px] py-4"
              value={settings.event_lead_minutes}
              onChange={(event) => void save({ event_lead_minutes: Number(event.target.value) })}
            >
              {numberOptions(LEADS, settings.event_lead_minutes, leadText)}
            </Field>
          )}
          <SettingRow title="Morning brief" sub="What your day looks like.">
            <OnOff label="morning brief" on={settings.brief_push} onChange={(on) => void save({ brief_push: on })} />
          </SettingRow>
          {settings.brief_push && (
            <TimeField label="Brief at" value={hhmm(settings.brief_time)} onChange={(time) => void save({ brief_time: time })} />
          )}
          <SettingRow title="Habits" sub="Only if some are still open.">
            <OnOff
              label="habit reminder"
              on={settings.habit_nudge_time !== null}
              onChange={(on) => void save({ habit_nudge_time: on ? "20:00" : null })}
            />
          </SettingRow>
          {settings.habit_nudge_time !== null && (
            <TimeField label="Habits at" value={hhmm(settings.habit_nudge_time)} onChange={(time) => void save({ habit_nudge_time: time })} />
          )}
          <QuietHours
            start={settings.quiet_start && hhmm(settings.quiet_start)}
            end={settings.quiet_end && hhmm(settings.quiet_end)}
            onChange={(quiet_start, quiet_end) => void save({ quiet_start, quiet_end })}
          />
          <Button icon="bell" className="ml-[3px] mt-4" busy={busy} onClick={() => void sendTest()}>
            Send a test
          </Button>
        </LoadState>
      )}
    </Section>
  );
}

interface TimeFieldProps {
  label: string;
  value: string;
  onChange: (time: string) => void;
}

/** Saves once a whole time is there. While someone types it, the browser says it is empty. */
export function TimeField({ label, value, onChange }: TimeFieldProps) {
  return (
    <Field
      type="time"
      label={label}
      className="w-[160px] py-3"
      value={value}
      onChange={(event) => event.target.value && onChange(event.target.value)}
    />
  );
}

interface QuietHoursProps {
  start: string | null;
  end: string | null;
  onChange: (start: string | null, end: string | null) => void;
}

export function QuietHours({ start, end, onChange }: QuietHoursProps) {
  const on = Boolean(start && end);
  return (
    <>
      <SettingRow title="Quiet hours" sub="Nothing rings between these times. What you miss doesn't ring later.">
        <OnOff label="quiet hours" on={on} onChange={(next) => (next ? onChange("22:30", "07:00") : onChange(null, null))} />
      </SettingRow>
      {start && end && (
        <div className="flex flex-wrap gap-4">
          <TimeField label="From" value={start} onChange={(time) => onChange(time, end)} />
          <TimeField label="To" value={end} onChange={(time) => onChange(start, time)} />
        </div>
      )}
    </>
  );
}
