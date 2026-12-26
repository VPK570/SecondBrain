// Rows kept on the device so lists show at once on the next visit.
// Plain storage helpers: no React and no network, so any file can import this.

const PREFIX = "sb-data:v1:";

// Parsed copies, so several components reading one key share one array.
const parsed: Record<string, { raw: string; rows: unknown[] }> = {};

// Goes up on every clear. A load that began before a sign-out must not write
// the old user's rows back after it.
let epoch = 0;

export function savedRowsEpoch() {
  return epoch;
}

export function readSavedRows<T>(key: string): T[] | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (raw === null) return undefined;
    const known = parsed[key];
    if (known && known.raw === raw) return known.rows as T[];
    const rows: unknown = JSON.parse(raw);
    if (!Array.isArray(rows)) return undefined;
    parsed[key] = { raw, rows };
    return rows as T[];
  } catch {
    return undefined; // storage blocked or damaged: same as nothing saved
  }
}

/** Only call this with rows from a successful load. `startedAt` is `savedRowsEpoch()` from before it. */
export function writeSavedRows(key: string, rows: unknown[], startedAt: number = epoch) {
  if (typeof window === "undefined" || startedAt !== epoch) return;
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(rows));
  } catch {
    // Full or blocked storage. The rows are still in memory for this visit.
  }
}

export function clearSavedRows() {
  epoch++;
  Object.keys(parsed).forEach((key) => delete parsed[key]);
  if (typeof window === "undefined") return;
  try {
    const store = window.localStorage;
    const keys: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key !== null && key.indexOf(PREFIX) === 0) keys.push(key);
    }
    keys.forEach((key) => store.removeItem(key));
  } catch {
    // Storage is blocked, so nothing was saved either.
  }
}
