"use client";

import { usePhoneStatus } from "@/components/phone/usePhoneStatus";
import { useReminderSettings } from "@/components/phone/useReminderSettings";
import { ButtonLink, Field, Section } from "@/components/retro";
import { DEFAULT_REMINDERS, type ReminderSettings } from "@/lib/native/reminderSettings";
import { toast } from "@/lib/toast";
import { leadText, numberOptions, OnOff, SettingRow } from "./parts";
import { QuietHours, TimeField } from "./WebReminders";

const LEADS = [0, 5, 10, 15, 30, 60];

/** The Android app's own reminders. They are kept on this phone and work without a connection. */
export function PhoneReminders() {
  const status = usePhoneStatus();
  const [settings, saveSettings] = useReminderSettings();
  const save = (patch: Partial<ReminderSettings>) => {
    if (!saveSettings(patch)) toast.error("This couldn't be saved on your phone.");
  };

  return (
    <Section title="Reminders">
      <p className="text-body-md text-dim">
        Tasks with a time ring at that time. These settings are for this phone only.
      </p>
      {status && !status.notifications && (
        <div className="my-3 border-3 border-line bg-panel p-3">
          <p className="text-body-md">Notifications are off, so nothing rings yet.</p>
          <ButtonLink variant="main" icon="bell" href="/settings/phone?step=notifications" className="mb-[3px] ml-[3px] mt-3">
            Turn them on
          </ButtonLink>
        </div>
      )}
      <Field
        as="select"
        label="Calendar events"
        className="max-w-[340px] py-4"
        value={settings.eventLeadMinutes}
        onChange={(event) => save({ eventLeadMinutes: Number(event.target.value) })}
      >
        {numberOptions(LEADS, settings.eventLeadMinutes, leadText)}
      </Field>
      <SettingRow title="Repeat important tasks" sub="High priority ones ring every 5 minutes, up to 6 times, until you answer.">
        <OnOff label="repeat important tasks" on={settings.repeatImportant} onChange={(on) => save({ repeatImportant: on })} />
      </SettingRow>
      <SettingRow title="Habits" sub="Only if some are still open.">
        <OnOff
          label="habit reminder"
          on={settings.habitTime !== null}
          onChange={(on) => save({ habitTime: on ? DEFAULT_REMINDERS.habitTime : null })}
        />
      </SettingRow>
      {settings.habitTime !== null && (
        <TimeField label="Habits at" value={settings.habitTime} onChange={(habitTime) => save({ habitTime })} />
      )}
      <QuietHours
        start={settings.quietStart}
        end={settings.quietEnd}
        onChange={(quietStart, quietEnd) => save({ quietStart, quietEnd })}
      />
    </Section>
  );
}
