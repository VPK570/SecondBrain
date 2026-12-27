"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import useSWR, { useSWRConfig } from "swr";
import { ConnectCalendar } from "@/components/calendar/ConnectCalendar";
import { useNative } from "@/components/phone/useNative";
import { Button, LoadState, Section, Sheet } from "@/components/retro";
import { apiFetch } from "@/lib/api";
import { toast } from "@/lib/toast";
import { CheckRow, SettingRow } from "./parts";
import { useUserSettings } from "./useUserSettings";

const notSetUp = (key: string) => `Google Calendar isn't set up on this server yet: ${key} is missing or empty.`;

/** What Google or our own callback can answer, in words. */
const PROBLEMS: Record<string, string> = {
  access_denied: "Google Calendar wasn't connected. You can try again any time.",
  invalid_state: "That took too long. Please connect again.",
  no_refresh_token: "Google didn't allow lasting access. Remove Second Brain at myaccount.google.com/permissions, then connect again.",
  db_save_failed: "The connection couldn't be saved. Please try again.",
  missing_client_id: notSetUp("GOOGLE_CALENDAR_CLIENT_ID"),
  missing_client_secret: notSetUp("GOOGLE_CALENDAR_CLIENT_SECRET"),
  missing_redirect_uri: notSetUp("GOOGLE_CALENDAR_REDIRECT_URI"),
  missing_service_key: notSetUp("SUPABASE_SERVICE_ROLE_KEY"),
};
const PROBLEM = "Google Calendar couldn't be connected. Please try again.";

const MAX_CALENDARS = 10;

interface GoogleCalendar {
  id: string;
  name: string;
  primary: boolean;
}

export function CalendarSettings({ userId }: { userId: string }) {
  const native = useNative();
  const router = useRouter();
  const params = useSearchParams();
  const { mutate: refresh } = useSWRConfig();
  const state = useUserSettings(userId);
  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const { settings, save, mutate, status } = state;
  const isConnected = settings.google_calendar_connected;

  const refreshEvents = () =>
    void refresh((key) => typeof key === "string" && key.indexOf(`calendarEvents:${userId}:`) === 0);

  // The app hears about a connection made in the browser when this list refreshes.
  const known = useRef<boolean | null>(null);
  useEffect(() => {
    if (status !== "ready") return;
    if (known.current !== null && known.current !== isConnected) refreshEvents();
    known.current = isConnected;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, isConnected]);

  // Back from Google, which ends at /settings?connected=true or ?error=<code>.
  const connected = params.get("connected") === "true";
  const problem = params.get("error");
  useEffect(() => {
    if (!connected && !problem) return;
    if (problem) toast.error(PROBLEMS[problem] ?? PROBLEM);
    else {
      toast.success("Google Calendar connected");
      void mutate();
      refreshEvents();
    }
    router.replace("/settings");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [connected, problem]);

  async function disconnect() {
    setLeaving(true);
    const res = await apiFetch("/api/google-calendar/disconnect", { method: "POST" }).catch(() => null);
    setLeaving(false);
    await mutate();
    if (!res?.ok) {
      toast.error("Google Calendar couldn't be disconnected. Please try again.");
      return;
    }
    setAsking(false);
    toast.success("Google Calendar disconnected");
  }

  async function choose(ids: string[]) {
    if (ids.length > MAX_CALENDARS) toast.error(`Pick up to ${MAX_CALENDARS} calendars.`);
    else if (await save({ calendar_ids: ids })) refreshEvents();
  }

  return (
    <Section title="Google Calendar">
      <LoadState of={[state]} rows={1}>
        {isConnected ? (
          <>
            <SettingRow title="Connected" sub="Tasks with a deadline show up in Google, and your events show up here.">
              <Button onClick={() => setAsking(true)}>Disconnect</Button>
            </SettingRow>
            <CalendarList userId={userId} chosen={settings.calendar_ids} onChoose={(ids) => void choose(ids)} />
          </>
        ) : (
          <>
            <p className="text-body-md text-dim">See your events next to your tasks, and your deadlines in Google.</p>
            <div className="ml-[3px] mt-4">
              <ConnectCalendar>Connect</ConnectCalendar>
            </div>
            {native && <BrowserNote />}
          </>
        )}
      </LoadState>
      <Sheet open={asking} onClose={() => setAsking(false)} title="Disconnect Google Calendar?">
        <p className="text-[17px]">
          The events made from your tasks are taken out of Google Calendar. Your own events stay there, but no longer show
          up here.
        </p>
        <div className="mx-[3px] mb-[3px] mt-6 flex flex-wrap gap-3">
          <Button variant="main" className="flex-1" onClick={() => setAsking(false)}>
            Keep it
          </Button>
          <Button variant="danger" busy={leaving} onClick={() => void disconnect()}>
            Disconnect
          </Button>
        </div>
      </Sheet>
    </Section>
  );
}

function BrowserNote() {
  return (
    <p className="mt-3 text-sub text-dim">
      Google only allows this in a browser, so our website opens. Sign in there if it asks, then come back here.
    </p>
  );
}

class CalendarsFailed extends Error {}

async function loadCalendars(): Promise<GoogleCalendar[]> {
  const res = await apiFetch("/api/google-calendar/calendars");
  const body = (await res.json().catch(() => ({}))) as { calendars?: GoogleCalendar[]; error?: string };
  if (!res.ok || !body.calendars) throw new CalendarsFailed(body.error ?? "failed");
  return body.calendars;
}

interface CalendarListProps {
  userId: string;
  chosen: string[];
  onChoose: (ids: string[]) => void;
}

/** Which calendars to show events from. */
function CalendarList({ userId, chosen, onChoose }: CalendarListProps) {
  const native = useNative();
  const { data, error, mutate } = useSWR<GoogleCalendar[], Error>(`calendarList:${userId}`, loadCalendars, {
    shouldRetryOnError: false,
  });

  if (error && !data) {
    const reconnect = ["needs_reconnect", "calendar_revoked", "calendar_not_connected"].indexOf(error.message) >= 0;
    return (
      <div className="py-3">
        <p className="text-body-md text-dim">
          {reconnect
            ? "Google wants you to connect again before you can choose calendars."
            : "Your list of calendars didn't load. The ones you chose still work."}
        </p>
        <div className="ml-[3px] mt-3">
          {reconnect ? (
            <ConnectCalendar>Connect again</ConnectCalendar>
          ) : (
            <Button icon="loop" onClick={() => void mutate()}>
              Try again
            </Button>
          )}
        </div>
        {reconnect && native && <BrowserNote />}
      </div>
    );
  }
  if (!data) {
    return (
      <p role="status" className="py-3 text-body-md text-dim">
        Loading your calendars...
      </p>
    );
  }
  return (
    <div role="group" aria-label="Show events from" className="pt-3">
      <p className="font-pixel text-[19px] leading-[1.15] text-dim">Show events from</p>
      {data.map((calendar) => {
        // The main calendar is saved under Google's short name for it.
        const id = calendar.primary ? "primary" : calendar.id;
        const checked = chosen.indexOf(id) >= 0;
        return (
          <CheckRow
            key={calendar.id}
            label={calendar.name}
            sub={calendar.primary ? "Your main calendar" : undefined}
            checked={checked}
            onChange={(on) => onChoose(on ? chosen.concat(id) : chosen.filter((other) => other !== id))}
          />
        );
      })}
    </div>
  );
}
