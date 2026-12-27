"use client";

import { useCallback, useMemo } from "react";
import useSWR, { mutate as swrMutate, type KeyedMutator } from "swr";
import { apiFetch } from "@/lib/api";
import {
  answerFrom,
  changeAnswer,
  eventInDays,
  isTooFarToKeep,
  type CalendarAnswer,
} from "@/lib/calendarAnswer";
import {
  shiftDay,
  type CalendarItem,
  type CalendarSource,
  type EventPatch,
  type NewEvent,
} from "@/lib/calendarEvent";
import { dayKey } from "@/lib/dates";
import { SIGNED_OUT, toLoadError, type DbError, type LoadError } from "@/lib/dbError";
import { runMutation, type DbResult } from "@/lib/mutate";
import { newClientId } from "@/lib/offline/queue";
import { parseLocalDate } from "@/lib/parseLocalDate";
import { rowsView, type RowsState } from "@/lib/rows";
import { dropSavedRows, readSavedRows, savedKeys, savedRowsEpoch, writeSavedRows } from "@/lib/savedRows";
import { useUser } from "@/lib/session";
import { showToast, toast } from "@/lib/toast";

export type { CalendarItem, CalendarSource, EventPatch, NewEvent } from "@/lib/calendarEvent";

const PATH = "/api/google-calendar/events";
const KEY = "calendarEvents:";
const REFRESH_MS = 5 * 60 * 1000;

/** What to tell the user for each `error` the routes answer with. */
const MESSAGES: Record<string, string> = {
  calendar_revoked: "Google Calendar access was removed. Reconnect it in Settings.",
  calendar_not_connected: "Google Calendar isn't connected. Connect it in Settings.",
  needs_reconnect: "Google needs your permission again. Reconnect the calendar in Settings.",
  read_only: "This calendar can only be read, not changed.",
  invited: "Someone else made this event, so only they can change it.",
  google_event: "Google made this event, so it can only be changed there.",
  task_event: "This belongs to a task. Change the task instead.",
  whole_series: "Repeating events can only be changed one at a time here.",
  cannot_move: "One day of a repeating event can't go to another calendar.",
  event_gone: "It's no longer in Google Calendar.",
  calendar_gone: "That calendar can't be found.",
  busy: "Google is busy. Try again in a minute.",
  bad_title: "Give it a name, up to 300 letters.",
  reserved_title: "A name can't start with [SB]. The app uses that for your tasks.",
  bad_times: "It has to end after it starts.",
  bad_request: "That can't be saved. Check the name and the times.",
  unauthorized: SIGNED_OUT.message,
};
const NO_ANSWER = "Google Calendar didn't answer. Try again in a minute.";

interface ErrorBody {
  error?: string;
  /** Set when our own database failed, not Google. */
  code?: string;
}

// ── Reading ──────────────────────────────────────────────────────────

/** Every stretch of days loaded since the app opened, so an edit can reach all of them. */
const loaded: Record<string, true> = {};
let revokedToastShown = false;

function eventsUrl(day: string, days: number) {
  const from = parseLocalDate(day).toISOString();
  const to = parseLocalDate(shiftDay(day, days)).toISOString();
  return `${PATH}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`;
}

/** Forgets saved days far from today. Every day looked at is saved apart, so they would pile up. */
function dropOldSaved(today = dayKey(new Date())) {
  dropSavedRows(
    savedKeys(KEY).filter((key) => {
      const day = key.match(/:(\d{4}-\d\d-\d\d):\d+$/)?.[1];
      return day && isTooFarToKeep(day, today);
    })
  );
}

async function readError(res: Response): Promise<ErrorBody> {
  return ((await res.json().catch(() => null)) as ErrorBody | null) ?? {};
}

/** One load. Saves the answer, or throws a LoadError. */
export async function fetchAnswer(key: string, day: string, days: number): Promise<CalendarAnswer[]> {
  loaded[key] = true;
  const startedAt = savedRowsEpoch();
  let res: Response;
  try {
    res = await apiFetch(eventsUrl(day, days));
  } catch (e) {
    throw toLoadError(e);
  }
  if (res.status === 401) throw SIGNED_OUT;
  if (!res.ok) {
    const { error = "", code } = await readError(res);
    if (code) throw toLoadError({ message: error, code });
    throw { kind: "unknown", message: MESSAGES[error] ?? NO_ANSWER } satisfies LoadError;
  }
  const body = (await res.json().catch(() => null)) as (Partial<CalendarAnswer> & { revoked?: boolean }) | null;
  if (!body || typeof body.connected !== "boolean") throw toLoadError(null);
  if (body.revoked && !revokedToastShown) {
    revokedToastShown = true;
    toast.error(MESSAGES.calendar_revoked);
  }
  const answer: CalendarAnswer = {
    connected: body.connected,
    day,
    days,
    events: body.events ?? [],
    calendars: body.calendars ?? [],
  };
  // One answer, kept as a list of one, so it can be saved and changed like any other rows.
  writeSavedRows(key, [answer], startedAt);
  dropOldSaved();
  return [answer];
}

export interface CalendarState {
  events: CalendarItem[];
  /** Null while it isn't known yet. */
  connected: boolean | null;
  status: RowsState<unknown>["status"];
  stale: boolean;
  error: LoadError | null;
  retry: () => void;
  mutate: KeyedMutator<CalendarAnswer[]>;
}

const NO_CALENDARS: CalendarSource[] = [];

/** These days as saved on the device, or put together from another stretch that has them. */
function savedAnswer(userId: string, key: string, day: string, days: number): CalendarAnswer[] | undefined {
  const exact = readSavedRows<CalendarAnswer>(key);
  if (exact) return exact;
  const others = savedKeys(`${KEY}${userId}:`).map((other) => readSavedRows<CalendarAnswer>(other)?.[0]);
  const found = answerFrom(others.filter((answer): answer is CalendarAnswer => Boolean(answer?.day)), day, days);
  return found && [found];
}

/** `useCalendarEvents`, plus the calendars the events came from. */
export function useCalendar(day: string, days = 1): CalendarState & { calendars: CalendarSource[] } {
  const user = useUser();
  const key = `${KEY}${user.id}:${day}:${days}`;
  const saved = useMemo(() => savedAnswer(user.id, key, day, days), [user.id, key, day, days]);
  const { data, error, mutate } = useSWR<CalendarAnswer[], LoadError>(key, () => fetchAnswer(key, day, days), {
    // The app turns this on, but here it would show one day's events under another.
    keepPreviousData: false,
    // Google doesn't tell us about changes, so look now and then.
    refreshInterval: REFRESH_MS,
    revalidateOnFocus: true,
    dedupingInterval: 60 * 1000,
    shouldRetryOnError: (e: unknown) => (e as LoadError).kind === "offline",
  });
  const retry = useCallback(() => void mutate(), [mutate]);
  const { rows, status, stale, error: problem } = rowsView(data, saved, error);
  const answer = rows[0] as CalendarAnswer | undefined;
  // Google counts all-day events in the calendar's own time zone, so a neighbouring day can slip in.
  const events = useMemo(() => (answer?.events ?? []).filter((e) => eventInDays(e, day, days)), [answer, day, days]);
  return {
    events,
    connected: answer ? answer.connected : null,
    calendars: answer?.calendars ?? NO_CALENDARS,
    status,
    stale,
    error: problem,
    retry,
    mutate,
  };
}

/**
 * Google Calendar events for `days` local days from `day` ("YYYY-MM-DD"). They
 * are kept on the device and shown at once on the next visit.
 *
 * - "ready", connected true, no events: nothing is planned.
 * - "ready", connected false: there is no Google Calendar to show.
 * - "error": it did not load, and nothing was saved. `error` says why.
 */
export function useCalendarEvents(day: string, days = 1): CalendarState {
  const { events, connected, status, stale, error, retry, mutate } = useCalendar(day, days);
  return { events, connected, status, stale, error, retry, mutate };
}

// ── Writing ──────────────────────────────────────────────────────────

const UNSAVED = "new:";

/** Added here, but Google hasn't confirmed it yet, so it can't be changed. */
export const isUnsaved = (event: { id: string }) => event.id.indexOf(UNSAVED) === 0;

export interface WriteOptions {
  /** Let Google email the guests. Off unless the user asks for it. */
  notifyGuests?: boolean;
}

type Answered = DbResult<CalendarItem>;

/** Sends one change. The result has the shape runMutation expects, with an error people can read. */
async function send(method: "POST" | "PATCH" | "DELETE", query: string, body?: object): Promise<Answered> {
  const res = await apiFetch(`${PATH}${query}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) {
    const { error = "" } = await readError(res);
    const problem: DbError = { message: MESSAGES[error] ?? NO_ANSWER };
    return { data: null, error: problem };
  }
  const { event = null } = (await res.json()) as { event?: CalendarItem | null };
  return { data: event, error: null };
}

/** Changes to one event go out in order, so a quick second one can't overtake the first. */
const waiting: Record<string, Promise<unknown>> = {};

function inTurn<T>(id: string, work: () => Promise<T>): Promise<T> {
  const turn = (waiting[id] ?? Promise.resolve()).then(work, work);
  waiting[id] = turn;
  return turn;
}

/** Shows `next` in place of `old` at once, sends the change, and puts things back if that fails. */
async function change(
  old: CalendarItem | null,
  next: CalendarItem | null,
  errorMsg: string,
  request: () => Promise<Answered>
) {
  const keys = Object.keys(loaded);
  return runMutation<CalendarAnswer[], CalendarItem>({
    key: keys,
    optimistic: (answers) => (answers ?? []).map((answer) => changeAnswer(answer, old, next)),
    request: async () => {
      const result = await inTurn((old ?? next)!.id, request);
      const saved = result.data;
      // Google's version replaces the one shown so far, which for a new event had no real id.
      if (saved && next) {
        await Promise.all(
          keys.map((key) =>
            swrMutate<CalendarAnswer[]>(key, (a) => a?.map((answer) => changeAnswer(answer, next, saved)), {
              revalidate: false,
            })
          )
        );
      }
      return result;
    },
    expectData: next !== null,
    errorMsg,
  });
}

/** Adds an event, to the main calendar unless told otherwise. */
export async function createEvent(input: NewEvent): Promise<CalendarItem | null> {
  const { title, start, end, allDay, calendarId = "primary" } = input;
  const shown: CalendarItem = {
    id: `${UNSAVED}${newClientId()}`,
    calendarId,
    title,
    start,
    end,
    allDay,
    htmlLink: null,
    location: null,
  };
  const res = await change(null, shown, "Couldn't add the event", () =>
    send("POST", "", { title, start, end, allDay, calendarId })
  );
  if (!res.ok) return null;
  showToast("success", "Event added", { who: "event" });
  return res.data;
}

async function saveEvent(event: CalendarItem, patch: EventPatch, options: WriteOptions): Promise<CalendarItem | null> {
  const { calendarId, ...fields } = patch;
  const moveTo = calendarId && calendarId !== event.calendarId ? calendarId : undefined;
  const res = await change(event, { ...event, ...patch }, "Couldn't change the event", () =>
    send("PATCH", "", { id: event.id, calendarId: event.calendarId, ...fields, moveTo, ...options })
  );
  return res.ok ? res.data : null;
}

/**
 * Changes an event, with an Undo toast. For a repeating event this changes only
 * the one occurrence. Pass start, end and allDay together.
 */
export async function updateEvent(
  event: CalendarItem,
  patch: EventPatch,
  { message = "Event saved", ...options }: WriteOptions & { message?: string } = {}
): Promise<CalendarItem | null> {
  const saved = await saveEvent(event, patch, options);
  if (!saved) return null;
  const before: EventPatch = { title: event.title, start: event.start, end: event.end, allDay: event.allDay };
  if (patch.calendarId) before.calendarId = event.calendarId;
  toast.undo(message, () => void saveEvent(saved, before, options), "event");
  return saved;
}

/** Deletes an event. For a repeating event, only the one occurrence. Ask first. */
export async function deleteEvent(event: CalendarItem, options: WriteOptions = {}): Promise<boolean> {
  const query = new URLSearchParams({ id: event.id, calendarId: event.calendarId });
  if (options.notifyGuests) query.set("notifyGuests", "true");
  const res = await change(event, null, "Couldn't delete the event", () => send("DELETE", `?${query}`));
  if (res.ok) showToast("success", "Event deleted", { who: "event" });
  return res.ok;
}
