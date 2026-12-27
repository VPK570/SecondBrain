"use client";

import { useRef, useState } from "react";
import { Button, ButtonLink, Chip, Field, Sheet, type Kind } from "@/components/retro";
import type { CalendarItem, CalendarSource } from "@/lib/calendarClient";
import {
  draftMinutes,
  draftOf,
  draftProblem,
  moveStart,
  setAllDay,
  setMinutes,
  type Draft,
} from "@/lib/calendarDraft";
import { ConnectCalendar } from "./ConnectCalendar";
import { ReadOnlyEvent } from "./ReadOnlyEvent";

/** What the sheet is for: something new, or an event that exists. */
export type SheetSubject =
  | { type: "new"; kind: "task" | "event"; draft: Draft }
  /** `draft` when a change failed to save and is offered again. */
  | { type: "edit"; event: CalendarItem; draft?: Draft };

interface ItemSheetProps {
  subject: SheetSubject | null;
  calendars: CalendarSource[];
  connected: boolean | null;
  onClose: () => void;
  onAdd: (kind: "task" | "event", draft: Draft) => void;
  onSave: (event: CalendarItem, draft: Draft, notifyGuests: boolean) => void;
  onDelete: (event: CalendarItem, notifyGuests: boolean) => void;
}

const LENGTHS = [15, 30, 45, 60, 90, 120];
const lengthText = (m: number) => (m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`);

/** The sheet to add a task or an event, and to change or delete an event. */
export function ItemSheet({ subject, onClose, ...rest }: ItemSheetProps) {
  // A new form for every opening, and the old one stays while the sheet slides away.
  const opened = useRef<{ subject: SheetSubject | null; n: number }>({ subject: null, n: 0 });
  if (opened.current.subject !== subject) opened.current = { subject, n: opened.current.n + 1 };
  const nameRef = useRef<HTMLInputElement>(null);

  const locked = subject?.type === "edit" && subject.event.lock;
  return (
    <Sheet
      open={subject !== null}
      onClose={onClose}
      title={subject?.type === "new" ? "New" : "Event"}
      initialFocus={subject?.type === "new" ? nameRef : undefined}
    >
      {subject &&
        (subject.type === "edit" && locked ? (
          <ReadOnlyEvent event={subject.event} calendars={rest.calendars} />
        ) : (
          <Form key={opened.current.n} subject={subject} nameRef={nameRef} {...rest} />
        ))}
    </Sheet>
  );
}

type FormProps = Omit<ItemSheetProps, "subject" | "onClose"> & {
  subject: SheetSubject;
  nameRef: React.RefObject<HTMLInputElement | null>;
};

function Form({ subject, nameRef, calendars, connected, onAdd, onSave, onDelete }: FormProps) {
  const event = subject.type === "edit" ? subject.event : null;
  const [kind, setKind] = useState<Kind>(subject.type === "new" ? subject.kind : "event");
  const [draft, setDraft] = useState<Draft>(() => subject.draft ?? draftOf(event!));
  const [notify, setNotify] = useState(false);
  const [asking, setAsking] = useState(false);
  const [tried, setTried] = useState(false);

  const isEvent = kind === "event";
  const problem = draftProblem(draft);
  const shown = tried ? problem : null;
  const writable = calendars.filter((calendar) => calendar.writable);
  // One day of a repeating event has to stay in the calendar of the others.
  const canChoose = isEvent && writable.length > 1 && !event?.repeats;
  // The main calendar may be hidden in Settings. An event added there would seem to vanish.
  const calendarId = writable.some((c) => c.id === draft.calendarId) ? draft.calendarId : (writable[0]?.id ?? draft.calendarId);
  const adding = !event && isEvent;
  const blocked = adding && connected === false;
  const nowhere = adding && calendars.length > 0 && !writable.length;
  const change = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  function submit() {
    setTried(true);
    if (problem) {
      if (problem.field === "title") nameRef.current?.focus();
      return;
    }
    if (event) onSave(event, draft, notify);
    else onAdd(isEvent ? "event" : "task", { ...draft, calendarId });
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      {!event && (
        <div role="group" aria-label="What to add" className="mt-1 flex flex-wrap gap-3 p-[3px]">
          <Chip pressed={!isEvent} onClick={() => setKind("task")}>
            Task
          </Chip>
          <Chip pressed={isEvent} onClick={() => setKind("event")}>
            Event
          </Chip>
        </div>
      )}

      {blocked ? (
        <div className="mt-4">
          <p className="mb-4 text-body-md">Events live in Google Calendar. Connect it to add them here.</p>
          <div className="p-[3px]">
            <ConnectCalendar>Connect Google Calendar</ConnectCalendar>
          </div>
        </div>
      ) : nowhere ? (
        <div className="mt-4">
          <p className="mb-4 text-body-md">
            The calendars you see here can only be read. Turn on one of your own in Settings to add events.
          </p>
          <div className="p-[3px]">
            <ButtonLink href="/settings">Open settings</ButtonLink>
          </div>
        </div>
      ) : (
        <>
          {event?.repeats && (
            <p className="mt-1 text-body-md text-dim">This event repeats. What you do here only changes this one day.</p>
          )}
          <Field
            ref={nameRef}
            label="Name"
            className="mt-3"
            value={draft.title}
            maxLength={300}
            autoComplete="off"
            placeholder="What is it?"
            error={shown?.field === "title" ? shown.message : null}
            onChange={(e) => change({ title: e.target.value })}
          />
          <div className="mt-4 p-[3px]">
            <Chip
              pressed={draft.allDay}
              icon={draft.allDay ? "check" : undefined}
              onClick={() => setDraft((d) => setAllDay(d, !d.allDay))}
            >
              All day
            </Chip>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <Field
              label={isEvent ? "Starts" : "Day"}
              type="date"
              required
              className={draft.allDay && !isEvent ? "col-span-2" : undefined}
              value={draft.startDay}
              onChange={(e) => setDraft((d) => moveStart(d, { startDay: e.target.value }))}
            />
            {!draft.allDay && (
              <Field
                label={isEvent ? "At" : "Time"}
                type="time"
                required
                value={draft.startTime}
                onChange={(e) => setDraft((d) => moveStart(d, { startTime: e.target.value }))}
              />
            )}
            {isEvent && (
              <Field
                label={draft.allDay ? "Last day" : "Ends"}
                type="date"
                required
                value={draft.endDay}
                onChange={(e) => e.target.value && change({ endDay: e.target.value })}
              />
            )}
            {isEvent && !draft.allDay && (
              <Field
                label="At"
                aria-label="Ends at"
                type="time"
                required
                value={draft.endTime}
                onChange={(e) => e.target.value && change({ endTime: e.target.value })}
              />
            )}
          </div>
          {shown?.field === "end" && (
            <p role="alert" className="mt-2 text-sub text-late">
              {shown.message}
            </p>
          )}

          {!draft.allDay && (
            <>
              <p className="mt-4 font-pixel text-[19px] text-dim">How long</p>
              <div role="group" aria-label="How long" className="mt-1.5 flex flex-wrap gap-3 p-[3px]">
                {LENGTHS.map((m) => (
                  <Chip key={m} pressed={draftMinutes(draft) === m} onClick={() => setDraft((d) => setMinutes(d, m))}>
                    {lengthText(m)}
                  </Chip>
                ))}
              </div>
            </>
          )}

          {canChoose && (
            <Field
              as="select"
              label="Calendar"
              className="mt-4"
              value={calendarId}
              onChange={(e) => change({ calendarId: e.target.value })}
            >
              {writable.map((calendar) => (
                <option key={calendar.id} value={calendar.id}>
                  {calendar.name}
                </option>
              ))}
            </Field>
          )}

          {event?.guests && (
            <div className="mt-4">
              <p className="text-body-md text-dim">This event has guests. They get no email unless you turn it on.</p>
              <div className="mt-2 p-[3px]">
                <Chip pressed={notify} icon={notify ? "check" : undefined} onClick={() => setNotify(!notify)}>
                  Email the guests
                </Chip>
              </div>
            </div>
          )}

          {isEvent && (
            <p className="mt-3.5 text-body-md text-dim">
              {event ? "Changes here also change your Google Calendar." : "This goes into your Google Calendar."}{" "}
              {event?.htmlLink && (
                <a href={event.htmlLink} target="_blank" rel="noopener noreferrer" className="text-event-ink underline underline-offset-4">
                  Open it there
                </a>
              )}
            </p>
          )}

          <div className="mx-[3px] mb-[3px] mt-6 flex flex-wrap gap-3">
            <Button type="submit" variant="main" className="flex-1">
              {event ? "Save" : "Add"}
            </Button>
            {event && (
              <Button variant="danger" onClick={() => setAsking(true)}>
                Delete
              </Button>
            )}
          </div>
        </>
      )}

      {event && (
        <Sheet open={asking} onClose={() => setAsking(false)} title="Delete this?">
          <p className="break-words text-[19px]">{event.title}</p>
          {event.repeats && <p className="mt-2 text-body-md text-dim">Only this one day. The other days stay.</p>}
          {event.guests && (
            <p className="mt-2 text-body-md text-dim">
              {notify ? "The guests get an email about it." : "The guests get no email about it."}
            </p>
          )}
          <div className="mx-[3px] mb-[3px] mt-6 flex gap-3">
            <Button variant="main" className="flex-1" onClick={() => setAsking(false)}>
              Keep it
            </Button>
            <Button variant="danger" onClick={() => onDelete(event, notify)}>
              Delete
            </Button>
          </div>
        </Sheet>
      )}
    </form>
  );
}
