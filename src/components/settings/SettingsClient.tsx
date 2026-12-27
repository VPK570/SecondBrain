"use client";

import { useState } from "react";
import { usePhoneStatus } from "@/components/phone/usePhoneStatus";
import { useNative } from "@/components/phone/useNative";
import { Button, ButtonLink, Page, PageTop, Pill, Section, Segmented, Sheet, useTheme, type Theme } from "@/components/retro";
import { signOut, useUser } from "@/lib/session";
import { CalendarSettings } from "./CalendarSettings";
import { ExportData } from "./ExportData";
import { SettingRow } from "./parts";
import { PhoneReminders } from "./PhoneReminders";
import { ScrollPause } from "./ScrollPause";
import { WebReminders } from "./WebReminders";
import { Widgets } from "./Widgets";

export function SettingsClient() {
  const { id: userId } = useUser();
  const native = useNative();
  return (
    <Page>
      <PageTop title="Settings" back="/more" />
      {native && <ThisPhone />}
      <CalendarSettings userId={userId} />
      {native ? <PhoneReminders /> : <WebReminders userId={userId} />}
      {native && <ScrollPause />}
      <Appearance />
      {native && <Widgets />}
      <ExportData />
      <Account native={native} />
    </Page>
  );
}

function ThisPhone() {
  const status = usePhoneStatus();
  const missing = status
    ? [status.notifications, status.batteryUnrestricted, status.pauseService, status.usageAccess].filter((on) => !on).length
    : 0;
  return (
    <Section title="This phone">
      <SettingRow title="Phone setup" sub="Notifications, battery, scroll pause and screen time">
        {status && <Pill kind={missing ? undefined : "habit"}>{missing ? `${4 - missing} of 4 on` : "All on"}</Pill>}
        <ButtonLink href="/settings/phone">Open</ButtonLink>
      </SettingRow>
    </Section>
  );
}

function Appearance() {
  const [theme, setTheme] = useTheme();
  return (
    <Section title="Appearance">
      <Segmented<Theme>
        label="Appearance"
        className="max-w-[420px]"
        value={theme}
        options={[
          { value: "dark", label: "Dark" },
          { value: "light", label: "Light" },
          { value: "auto", label: "Auto" },
        ]}
        onChange={setTheme}
      />
      <p className="mt-2 text-sub text-dim">Auto follows your device.</p>
    </Section>
  );
}

function Account({ native }: { native: boolean }) {
  const { name, email } = useUser();
  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  return (
    <Section title="Account">
      <p className="break-words text-row">{name}</p>
      {email && email !== name && <p className="break-words text-body-md text-dim">{email}</p>}
      <Button className="ml-[3px] mt-4" onClick={() => setAsking(true)}>
        Sign out
      </Button>
      <Sheet open={asking} onClose={() => setAsking(false)} title="Sign out?">
        <p className="text-[17px]">
          Everything you saved stays in your account. The copy on this device is cleared, so if you are offline, wait until
          you are back online.{native && " Reminders on this phone stop until you sign in again."}
        </p>
        <div className="mx-[3px] mb-[3px] mt-6 flex flex-wrap gap-3">
          <Button variant="main" className="flex-1" onClick={() => setAsking(false)}>
            Stay
          </Button>
          <Button
            busy={leaving}
            onClick={() => {
              setLeaving(true);
              void signOut();
            }}
          >
            Sign out
          </Button>
        </div>
      </Sheet>
    </Section>
  );
}
