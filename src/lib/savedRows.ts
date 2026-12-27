// Rows kept on the device so lists show at once on the next visit, and without
// a connection. Plain storage helpers: no React and no network.
//
// They live in IndexedDB, which has room for everything. It can't be read in one
// go while a page draws, so loadSavedRows() brings them into memory first, and
// SessionGate waits for that. Without IndexedDB they go to localStorage.
//
// Text that is still being typed stays in localStorage (`keepText`), because
// only that is written before the next line of code runs. The browser may close
// the page right after the last key.
import { clear, createStore, delMany, entries, set, type UseStore } from "idb-keyval";

const PREFIX = "sb-data:v1:";
/** Text being typed. Never moved out of localStorage. See drafts.ts and noteDrafts.ts. */
const TEXT = /^(drafts|noteDraft):/;

let memory: Record<string, unknown[]> = {};

// Goes up on every clear. A load that began before a sign-out must not write
// the old user's rows back after it.
let epoch = 0;

export function savedRowsEpoch() {
  return epoch;
}

// ── localStorage ─────────────────────────────────────────────────────

function localKeys(): string[] {
  const keys: string[] = [];
  try {
    const store = window.localStorage;
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (key !== null && key.indexOf(PREFIX) === 0) keys.push(key.slice(PREFIX.length));
    }
  } catch {
    // Storage is blocked, so nothing was saved either.
  }
  return keys;
}

function readLocal(key: string): unknown[] | undefined {
  try {
    const rows: unknown = JSON.parse(window.localStorage.getItem(PREFIX + key) ?? "null");
    return Array.isArray(rows) ? rows : undefined;
  } catch {
    return undefined; // storage blocked or damaged: same as nothing saved
  }
}

function writeLocal(key: string, rows: unknown[]) {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(rows));
  } catch {
    // Full or blocked storage. The rows are still in memory for this visit.
  }
}

function removeLocal(keys: string[]) {
  try {
    keys.forEach((key) => window.localStorage.removeItem(PREFIX + key));
  } catch {
    // Storage is blocked, so there is nothing to remove.
  }
}

// ── IndexedDB ────────────────────────────────────────────────────────

let store: UseStore | null = null;
let isBroken = false;

/** Its own database: idb-keyval can't add a second store to the one the capture queue is in. */
function db(): UseStore | null {
  if (isBroken || typeof indexedDB === "undefined") return null;
  if (!store) store = createStore("second-brain-rows", "rows");
  return store;
}

async function putRows(key: string, rows: unknown[]): Promise<boolean> {
  const device = db();
  if (!device) {
    writeLocal(key, rows);
    return false;
  }
  try {
    await set(key, rows, device);
    return true;
  } catch {
    return false; // The rows are still in memory for this visit.
  }
}

/** A key names its user: "tasks:<user>", "projectTasks:<user>:<project>". */
const isFor = (userId: string, key: string) => key.split(":").indexOf(userId) !== -1;

async function load(userId: string) {
  const startedAt = epoch;
  const device = db();
  let found: [string, unknown[]][] = [];
  if (device) {
    try {
      found = await entries<string, unknown[]>(device);
    } catch {
      isBroken = true;
    }
  }
  if (startedAt !== epoch) return;

  // Left behind when a sign-out was cut short.
  const foreign = found.map(([key]) => key).filter((key) => !isFor(userId, key));
  if (foreign.length && device) void delMany(foreign, device).catch(() => undefined);
  // Anything written while this was reading is newer.
  found.forEach(([key, rows]) => {
    if (isFor(userId, key) && !(key in memory)) memory[key] = rows;
  });

  // Up to version 2.0 all rows were in localStorage. Move them, and only then remove them there.
  const old = localKeys().filter((key) => !TEXT.test(key));
  await Promise.all(
    old.map(async (key) => {
      const rows = isFor(userId, key) && !(key in memory) ? readLocal(key) : undefined;
      if (rows) memory[key] = rows;
      const isMoved = rows ? await putRows(key, rows) : Boolean(db());
      if (isMoved) removeLocal([key]);
    })
  );
}

const loads: Record<string, Promise<void>> = {};

/** A database can stay silent, for example while another tab holds it. Never wait for it longer than this. */
const WAIT_MS = 1500;
const orGiveUp = (work: Promise<void>) =>
  Promise.race([work, new Promise<void>((resolve) => setTimeout(resolve, WAIT_MS))]);

/**
 * Brings this user's rows into memory. Call it before showing any list. It never
 * fails, and gives up waiting when the browser's database doesn't answer.
 */
export function loadSavedRows(userId: string): Promise<void> {
  if (!loads[userId]) loads[userId] = load(userId);
  return orGiveUp(loads[userId]);
}

// ── Lists ────────────────────────────────────────────────────────────

/** The same array each time, until it is written again. */
export function readSavedRows<T>(key: string): T[] | undefined {
  return memory[key] as T[] | undefined;
}

/** Only call this with rows from a successful load. `startedAt` is `savedRowsEpoch()` from before it. */
export function writeSavedRows(key: string, rows: unknown[], startedAt: number = epoch) {
  if (typeof window === "undefined" || startedAt !== epoch) return;
  memory[key] = rows;
  void putRows(key, rows);
}

/** The keys of the saved lists that start with `prefix`. */
export function savedKeys(prefix: string): string[] {
  return Object.keys(memory).filter((key) => key.indexOf(prefix) === 0);
}

export function dropSavedRows(keys: string[]) {
  if (!keys.length) return;
  keys.forEach((key) => delete memory[key]);
  const device = db();
  if (device) void delMany(keys, device).catch(() => undefined);
  else removeLocal(keys);
}

/** Removes everything, typed text too. Wait for it before leaving the page. */
export async function clearSavedRows(): Promise<void> {
  epoch++;
  memory = {};
  Object.keys(loads).forEach((userId) => delete loads[userId]);
  if (typeof window === "undefined") return;
  removeLocal(localKeys());
  const device = db();
  if (device) await orGiveUp(clear(device).catch(() => undefined));
}

// ── Text being typed ─────────────────────────────────────────────────

export function readText<T>(key: `drafts:${string}`): T[] | undefined {
  return typeof window === "undefined" ? undefined : (readLocal(key) as T[] | undefined);
}

/** Written before this returns. Like writeSavedRows, it does nothing after a sign-out. */
export function keepText(key: `drafts:${string}`, rows: unknown[], startedAt: number = epoch) {
  if (typeof window === "undefined" || startedAt !== epoch) return;
  writeLocal(key, rows);
}
