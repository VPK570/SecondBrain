// Checks what the browser sends to /api/google-calendar/events, and turns
// Google's failures into short codes. Pure. The browser has a message for each
// code in calendarClient.ts.
import { isRealDay, type EventTimes } from "@/lib/calendarEvent";
import { SYNCED_TASK_PREFIX } from "@/lib/schedule";

export const MAX_TITLE = 300;
/** Google allows 1024 characters in an id. */
const MAX_ID = 1024;

export type Checked<T> = { ok: true; value: T } | { ok: false; error: string };

export interface EventRef {
  id: string;
  calendarId: string;
  notifyGuests: boolean;
}

export interface CreateRequest {
  title: string;
  times: EventTimes;
  calendarId: string;
}

export interface UpdateRequest extends EventRef {
  title?: string;
  times?: EventTimes;
  /** Another calendar to put the event in. */
  moveTo?: string;
}

const bad = (error: string): { ok: false; error: string } => ({ ok: false, error });

function readId(value: unknown): string | null {
  if (typeof value !== "string" || !value || value.length > MAX_ID) return null;
  // Ids hold no spaces, and nothing that means something in an address.
  return /^[!-~]+$/.test(value) && !/[/\\?%]/.test(value) ? value : null;
}

function readTitle(value: unknown): Checked<string> {
  const title = typeof value === "string" ? value.trim() : "";
  if (!title || title.length > MAX_TITLE) return bad("bad_title");
  // The app hides events that start like this, because they mirror its own tasks.
  if (title.toLowerCase().indexOf(SYNCED_TASK_PREFIX.trim().toLowerCase()) === 0) return bad("reserved_title");
  return { ok: true, value: title };
}

/** A moment with its offset, such as "2026-12-27T17:15:00+05:30". Without one it could mean any time zone. */
function readMoment(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const parts = value.match(/^(\d{4}-\d\d-\d\d)T\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:\d\d)$/);
  if (!parts || !isRealDay(parts[1])) return null;
  const at = Date.parse(value);
  return Number.isNaN(at) ? null : at;
}

/** Start and end belong together. An all-day end is the first day after the event. */
export function readTimes(input: { start?: unknown; end?: unknown; allDay?: unknown }): Checked<EventTimes> {
  const { start, end, allDay } = input;
  if (typeof allDay !== "boolean") return bad("bad_times");
  if (allDay) {
    if (!isRealDay(start) || !isRealDay(end) || end <= start) return bad("bad_times");
    return { ok: true, value: { start, end, allDay } };
  }
  const from = readMoment(start);
  const to = readMoment(end);
  if (from === null || to === null || to <= from) return bad("bad_times");
  return { ok: true, value: { start: new Date(from).toISOString(), end: new Date(to).toISOString(), allDay } };
}

const asRecord = (body: unknown): Record<string, unknown> | null =>
  body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;

export function readCreate(body: unknown): Checked<CreateRequest> {
  const input = asRecord(body);
  if (!input) return bad("bad_request");
  const calendarId = input.calendarId === undefined ? "primary" : readId(input.calendarId);
  if (!calendarId) return bad("bad_request");
  const title = readTitle(input.title);
  if (!title.ok) return title;
  const times = readTimes(input);
  if (!times.ok) return times;
  return { ok: true, value: { title: title.value, times: times.value, calendarId } };
}

function readRef(input: Record<string, unknown>): EventRef | null {
  const id = readId(input.id);
  const calendarId = readId(input.calendarId);
  // Anything but a plain yes means that guests get no email.
  return id && calendarId ? { id, calendarId, notifyGuests: input.notifyGuests === true } : null;
}

export function readUpdate(body: unknown): Checked<UpdateRequest> {
  const input = asRecord(body);
  const ref = input && readRef(input);
  if (!input || !ref) return bad("bad_request");
  const value: UpdateRequest = ref;

  if (input.title !== undefined) {
    const title = readTitle(input.title);
    if (!title.ok) return title;
    value.title = title.value;
  }
  if (input.start !== undefined || input.end !== undefined || input.allDay !== undefined) {
    const times = readTimes(input);
    if (!times.ok) return times;
    value.times = times.value;
  }
  if (input.moveTo !== undefined) {
    const moveTo = readId(input.moveTo);
    if (!moveTo) return bad("bad_request");
    if (moveTo !== ref.calendarId) value.moveTo = moveTo;
  }
  if (value.title === undefined && !value.times && !value.moveTo) return bad("bad_request");
  return { ok: true, value };
}

/** DELETE has no body, so it uses the address. */
export function readDelete(query: URLSearchParams): Checked<EventRef> {
  const ref = readRef({
    id: query.get("id"),
    calendarId: query.get("calendarId"),
    notifyGuests: query.get("notifyGuests") === "true",
  });
  return ref ? { ok: true, value: ref } : bad("bad_request");
}

export interface Failure {
  status: number;
  error: string;
}

const REASONS: Record<string, Failure> = {
  insufficientPermissions: { status: 403, error: "needs_reconnect" },
  requiredAccessLevel: { status: 403, error: "read_only" },
  forbiddenForNonOrganizer: { status: 403, error: "invited" },
  rateLimitExceeded: { status: 429, error: "busy" },
  userRateLimitExceeded: { status: 429, error: "busy" },
  quotaExceeded: { status: 429, error: "busy" },
};

/** What went wrong at Google, without passing on its own text. */
export function googleFailure(e: unknown): Failure {
  const response = (e as { response?: { status?: number; data?: { error?: { errors?: { reason?: string }[] } } } } | null)
    ?.response;
  const reason = response?.data?.error?.errors?.[0]?.reason ?? "";
  if (REASONS[reason]) return REASONS[reason];
  switch (response?.status) {
    case 403:
      return { status: 403, error: "read_only" };
    case 404:
    case 410:
      return { status: 404, error: "event_gone" };
    case 429:
      return { status: 429, error: "busy" };
    default:
      return { status: 502, error: "calendar_save_failed" };
  }
}
