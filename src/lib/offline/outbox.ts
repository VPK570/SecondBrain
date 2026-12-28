// The changes that wait on this device for a connection. They live in
// IndexedDB, with a copy in memory because lists are drawn from it. All tabs
// share them: a tab that changes something tells the others to look again.
import { useSyncExternalStore } from "react";
import { createStore, delMany, setMany, values, type UseStore } from "idb-keyval";
import { newClientId } from "./queue";
import { mustWaitFor, type Change, type NewChange } from "./changes";

const NONE: Change[] = [];
let waiting: Change[] = NONE;
const listeners = new Set<() => void>();

function show(next: Change[]) {
  waiting = next.length ? next : NONE;
  listeners.forEach((listener) => listener());
}

let store: UseStore | null = null;

/** Its own database: idb-keyval can't add a second store to an existing one. */
function db(): UseStore | null {
  if (typeof indexedDB === "undefined") return null;
  if (!store) store = createStore("second-brain-changes", "changes");
  return store;
}

// Reading and writing take turns, so an older reading can't bring back what was just removed.
let turn: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const mine = turn.then(work, work);
  turn = mine.catch(() => undefined);
  return mine;
}

// ── Other tabs ───────────────────────────────────────────────────────

let channel: BroadcastChannel | null = null;

function listenToTabs() {
  if (channel || typeof BroadcastChannel === "undefined") return;
  channel = new BroadcastChannel("sb-changes");
  channel.onmessage = () => void readChanges();
}

const tellTabs = () => channel?.postMessage("changed");

// ── Reading and writing ──────────────────────────────────────────────

/** Ids of changes that are shown, but still on their way into the database. */
const writing = new Set<string>();

/** Looks at what is on the device. Every tab adds to it and sends from it. */
export async function readChanges(): Promise<void> {
  const device = db();
  if (!device) return;
  try {
    await inTurn(async () => {
      const kept = await values<Change>(device);
      show(kept.concat(waiting.filter(({ id }) => writing.has(id))).sort((a, b) => a.at - b.at));
    });
  } catch {
    // The database doesn't work. Then nothing can wait in it either.
  }
}

let loading: Promise<void> | null = null;
/** Like the saved rows: a database that stays silent must not keep the app from opening. */
const WAIT_MS = 1500;

/** Brings the changes into memory. Call it before showing any list. It never fails. */
export function loadChanges(): Promise<void> {
  listenToTabs();
  if (!loading) loading = readChanges();
  return Promise.race([loading, new Promise<void>((resolve) => setTimeout(resolve, WAIT_MS))]);
}

/** All changes that wait, oldest first. The same array until something changes. */
export const waitingChanges = () => waiting;

/** Whether these have to wait for something that was changed before. */
export const mustWait = (changes: NewChange[]) => mustWaitFor(waiting, changes);

/** Whether a row was made here and hasn't been sent yet. */
export const isOnlyHere = (table: NewChange["table"], rowId: string) =>
  waiting.some((change) => change.table === table && change.rowId === rowId && change.kind === "add");

/**
 * Keeps changes until they can be sent. The lists show them at once. False if
 * the device can't keep them, and then they are not shown either.
 */
export async function keepChanges(changes: NewChange[]): Promise<boolean> {
  const device = db();
  if (!device) return false;
  let last = waiting.length ? waiting[waiting.length - 1].at : 0;
  // The clock can stand still or go back, but the order has to stay.
  const kept = changes.map((change): Change => ({ ...change, id: newClientId(), at: (last = Math.max(Date.now(), last + 1)) }));
  const ids = kept.map(({ id }) => id);
  ids.forEach((id) => writing.add(id));
  show(waiting.concat(kept));
  try {
    await inTurn(() => setMany(kept.map((change): [string, Change] => [change.id, change]), device));
    tellTabs();
    return true;
  } catch {
    show(waiting.filter(({ id }) => ids.indexOf(id) === -1));
    return false;
  } finally {
    ids.forEach((id) => writing.delete(id));
  }
}

/** Forgets changes that were sent, or that the database will never take. */
export async function dropChanges(ids: string[]): Promise<void> {
  const device = db();
  if (!device) return;
  await inTurn(() => delMany(ids, device));
  show(waiting.filter(({ id }) => ids.indexOf(id) === -1));
  tellTabs();
}

export function subscribeChanges(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const onAnswer = new Set<() => void>();

/**
 * Call it when the database has answered. Browsers don't always say that the
 * connection is back, for example on Wi-Fi that had no internet for a while.
 * Then a list that loads again is the first sign of it.
 */
export function databaseAnswered() {
  if (waiting.length) onAnswer.forEach((listener) => listener());
}

/** Calls back when the database answers while something waits. */
export function subscribeAnswers(listener: () => void) {
  onAnswer.add(listener);
  return () => {
    onAnswer.delete(listener);
  };
}

/** The waiting changes, for drawing them into a list. */
export function useWaitingChanges(): Change[] {
  return useSyncExternalStore(subscribeChanges, waitingChanges, () => NONE);
}
