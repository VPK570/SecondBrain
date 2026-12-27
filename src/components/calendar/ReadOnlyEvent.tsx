import type { CalendarItem, CalendarSource } from "@/lib/calendarClient";
import type { EventLock } from "@/lib/calendarEvent";
import { draftOf, draftSpan } from "@/lib/calendarDraft";
import { dateText, timeText } from "@/lib/calendarLayout";

const WHY: Record<EventLock, string> = {
  "read-only": "You can look at this calendar but not change it.",
  invited: "Someone else made this event, so only they can change it.",
  google: "Google made this event, so it can only be changed there.",
};

const longDay = (day: string) => dateText(day, { weekday: "long", day: "numeric", month: "long" });

/** "Sunday 27 December, 5:15 pm to 5:45 pm", also when it takes several days. */
function whenOf(event: CalendarItem) {
  const draft = draftOf(event);
  const { startDay, endDay, allDay } = draft;
  if (allDay) return startDay === endDay ? longDay(startDay) : `${longDay(startDay)} to ${longDay(endDay)}`;
  const { start, end } = draftSpan(draft);
  const until = startDay === endDay ? timeText(end) : `${longDay(endDay)}, ${timeText(end)}`;
  return `${longDay(startDay)}, ${timeText(start)} to ${until}`;
}

/** An event that can only be looked at, and why. */
export function ReadOnlyEvent({ event, calendars }: { event: CalendarItem; calendars: CalendarSource[] }) {
  const calendar = calendars.find((c) => c.id === event.calendarId);
  return (
    <div className="k-event">
      <p className="mt-1 break-words text-[19px] font-semibold leading-tight">{event.title}</p>
      <p className="mt-2 font-pixel text-pixel text-kind-ink">{whenOf(event)}</p>
      {event.location && <p className="mt-2 break-words text-body-md">{event.location}</p>}
      {calendar && <p className="mt-2 break-words text-body-md text-dim">{calendar.name}</p>}
      <p className="mt-4 text-body-md text-dim">{WHY[event.lock ?? "read-only"]}</p>
      {event.htmlLink && (
        <a
          href={event.htmlLink}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[44px] items-center text-body-md text-kind-ink underline underline-offset-4"
        >
          Open in Google Calendar
        </a>
      )}
    </div>
  );
}
