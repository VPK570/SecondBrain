import type { ReactNode } from "react";
import { ButtonLink, Chip, LoadState, type Loadable } from "@/components/retro";
import type { CalendarState } from "@/lib/calendarClient";
import { ConnectCalendar } from "./ConnectCalendar";

/**
 * One line about Google Calendar when something needs saying. The tasks below
 * keep working, so this never takes the place of the calendar.
 */
export function CalendarNotice({ calendar, tasks }: { calendar: CalendarState; tasks: Loadable }) {
  if (calendar.status === "loading") {
    return (
      <div role="status" className="absolute inset-x-0 bottom-0 h-1 animate-pulse bg-event">
        <span className="sr-only">Getting your Google events</span>
      </div>
    );
  }
  if (calendar.status === "error") {
    const signedOut = calendar.error?.kind === "signed-out";
    return (
      <Line
        role="alert"
        action={
          signedOut ? (
            <ButtonLink href="/login">Sign in</ButtonLink>
          ) : (
            <Chip icon="loop" onClick={calendar.retry}>
              Try again
            </Chip>
          )
        }
      >
        Your Google events did not load. {calendar.error?.message}
      </Line>
    );
  }
  if (calendar.connected === false) {
    return <Line action={<ConnectCalendar>Connect</ConnectCalendar>}>See your Google events here too</Line>;
  }
  // One strip for both, or being offline would be said twice.
  const saved = [tasks, calendar].filter((state) => state.stale && state.status === "ready");
  return saved.length ? (
    <div className="pb-2.5">
      <LoadState of={saved}>{null}</LoadState>
    </div>
  ) : null;
}

function Line({ role, action, children }: { role?: "alert"; action: ReactNode; children: ReactNode }) {
  return (
    <div role={role} className="flex items-center gap-3 border-t-2 border-dotted border-rule py-2 pl-5 pr-4">
      <p className="min-w-0 flex-1 break-words text-sub">{children}</p>
      {action}
    </div>
  );
}
