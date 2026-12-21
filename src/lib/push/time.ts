// Pure timezone helpers for the push scheduler (runs on the server in UTC).

/** Date#getTimezoneOffset()-style minutes (UTC minus local) for an IANA zone at `at`. */
export function tzOffsetMinutes(timeZone: string, at: Date): number {
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).formatToParts(at);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
    const atSec = Math.floor(at.getTime() / 1000) * 1000;
    return Math.round((atSec - asUtc) / 60_000);
  } catch {
    return 0; // unknown zone → UTC
  }
}

/** Local day "YYYY-MM-DD" and minutes since local midnight in `timeZone`. */
export function localClock(timeZone: string, at: Date) {
  const offset = tzOffsetMinutes(timeZone, at);
  const local = new Date(at.getTime() - offset * 60_000).toISOString();
  return {
    day: local.slice(0, 10),
    minutes: Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16)),
    offset,
  };
}

/** "HH:mm" or "HH:mm:ss" → minutes since midnight; null if missing or malformed. */
export function timeToMinutes(value: string | null | undefined): number | null {
  if (!value) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(value);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  return h < 24 && min < 60 ? h * 60 + min : null;
}

/** Whether local `minutes` falls in quiet hours; handles ranges crossing midnight (22:00–07:00). */
export function inQuietHours(minutes: number, quietStart: string | null, quietEnd: string | null): boolean {
  const s = timeToMinutes(quietStart);
  const e = timeToMinutes(quietEnd);
  if (s === null || e === null || s === e) return false;
  return s < e ? minutes >= s && minutes < e : minutes >= s || minutes < e;
}

/**
 * Daily notification due now? True from `target` until `windowMinutes` later,
 * once per local day (the caller records the day it sent).
 */
export function dailySlotDue(
  nowMinutes: number,
  target: string | null,
  today: string,
  lastSentOn: string | null,
  windowMinutes = 180
): boolean {
  const t = timeToMinutes(target);
  if (t === null || lastSentOn === today) return false;
  return nowMinutes >= t && nowMinutes < t + windowMinutes;
}
