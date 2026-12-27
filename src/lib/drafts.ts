"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { readSavedRows, savedRowsEpoch, writeSavedRows } from "@/lib/savedRows";
import { useUser } from "@/lib/session";

// Text that is being typed. It is kept outside the component, so closing a sheet
// or a refresh of the list underneath can't lose it. Text that couldn't be saved
// stays on this device until it is, or until it is thrown away.

/** waiting: still typing. failed: only on this device. saved: shown until the list has it too. */
export type DraftState = "waiting" | "saving" | "failed" | "saved";

interface Draft {
  value: unknown;
  state: DraftState;
}

type Save = (value: unknown) => Promise<boolean>;

interface Job {
  save: Save;
  userId: string;
  /** From savedRowsEpoch(), so nothing is written back after signing out. */
  epoch: number;
  /** The value can be saved. An empty name can't. */
  ready: boolean;
  timer?: ReturnType<typeof setTimeout>;
  saving?: boolean;
}

const WAIT_MS = 800;

const drafts: Record<string, Draft> = {};
const jobs: Record<string, Job> = {};
/** How many components show each draft. */
const shown: Record<string, number> = {};
const listeners: (() => void)[] = [];

function subscribe(listener: () => void) {
  listeners.push(listener);
  return () => {
    listeners.splice(listeners.indexOf(listener), 1);
  };
}

function put(name: string, draft: Draft | null) {
  if (draft) drafts[name] = draft;
  else delete drafts[name];
  listeners.slice().forEach((listener) => listener());
}

const rowsKey = (userId: string) => `drafts:${userId}`;

function keepOnDevice({ userId, epoch }: Pick<Job, "userId" | "epoch">) {
  const unsaved = Object.keys(drafts).filter((name) => {
    const job = jobs[name];
    return job?.userId === userId && job.ready && drafts[name].state !== "saved";
  });
  writeSavedRows(rowsKey(userId), unsaved.map((name) => ({ id: name, value: drafts[name].value })), epoch);
}

const restored: Record<string, true> = {};

/** Brings back what couldn't be saved before the app was closed. */
function restore(userId: string) {
  if (restored[userId]) return;
  restored[userId] = true;
  const rows = readSavedRows<{ id: string; value: unknown }>(rowsKey(userId)) ?? [];
  rows.forEach(({ id, value }) => {
    if (drafts[id]) return;
    drafts[id] = { value, state: "failed" };
    jobs[id] = { save: async () => false, userId, epoch: savedRowsEpoch(), ready: true };
  });
}

async function run(name: string): Promise<void> {
  const job = jobs[name];
  if (!job) return;
  clearTimeout(job.timer);
  job.timer = undefined;
  const draft = drafts[name];
  // A save that is still running starts the next one itself.
  if (!draft || job.saving) return;
  job.saving = true;
  const { value } = draft;
  put(name, { value, state: "saving" });
  keepOnDevice(job);
  const ok = await job.save(value).catch(() => false);
  job.saving = false;

  const now = drafts[name];
  if (!now) return; // thrown away in the meantime
  if (now.value !== value) {
    if (job.ready && !job.timer) await run(name);
    else if (!job.ready && !shown[name]) put(name, null);
    return;
  }
  put(name, ok && !shown[name] ? null : { value, state: ok ? "saved" : "failed" });
  keepOnDevice(job);
}

function type(name: string, value: unknown, job: Pick<Job, "save" | "userId" | "ready">) {
  // The same object while a save is running, because that save still uses it.
  const current = (jobs[name] = Object.assign(jobs[name] ?? {}, job, { epoch: savedRowsEpoch() }) as Job);
  clearTimeout(current.timer);
  current.timer = job.ready ? setTimeout(() => void run(name), WAIT_MS) : undefined;
  put(name, { value, state: "waiting" });
}

/** Saves now instead of in a moment. */
function flush(name: string) {
  if (jobs[name]?.timer) void run(name);
}

/** Forgets every draft whose name starts with `prefix`, such as those of a deleted task. */
export function discardDrafts(prefix: string) {
  Object.keys(drafts)
    .filter((name) => name.indexOf(prefix) === 0)
    .forEach((name) => {
      clearTimeout(jobs[name].timer);
      put(name, null);
      keepOnDevice(jobs[name]);
    });
}

if (typeof document !== "undefined") {
  // The phone may close the app any time after this.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") Object.keys(jobs).forEach(flush);
  });
}

/** Compares two jsonb values. Postgres hands objects back with their keys in another order. */
export function sameJson(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
  const x = a as Record<string, unknown>;
  const y = b as Record<string, unknown>;
  return Object.keys({ ...x, ...y }).every((key) => sameJson(x[key], y[key]));
}

export interface DraftField<T> {
  /** What to show: the draft, or else the live value. */
  value: T;
  /** undefined when nothing was typed. */
  state: DraftState | undefined;
  set: (value: T) => void;
  /** Save now, for onBlur. */
  flush: () => void;
  retry: () => void;
  /** Go back to the live value. */
  discard: () => void;
}

/**
 * A value that saves itself a moment after the last change, and when its
 * component goes away. `ready` returns false for something that can't be saved,
 * such as an empty name: it stays on screen and is dropped at the end.
 */
export function useDraft<T>(
  name: string,
  live: T,
  save: (value: T) => Promise<boolean>,
  ready: (value: T) => boolean = () => true
): DraftField<T> {
  const { id: userId } = useUser();
  useState(() => restore(userId));
  const draft = useSyncExternalStore(
    subscribe,
    () => drafts[name],
    () => undefined
  );

  // Always save with the newest row, not the one from when typing began.
  const latest = useRef({ save, ready });
  latest.current = { save, ready };

  useEffect(() => {
    if (draft?.state === "saved" && sameJson(draft.value, live)) put(name, null);
  }, [name, draft, live]);

  useEffect(() => {
    shown[name] = (shown[name] ?? 0) + 1;
    return () => {
      shown[name]--;
      const job = jobs[name];
      const left = drafts[name];
      if (job?.timer) void run(name);
      else if (left && (left.state === "saved" || (left.state === "waiting" && !job?.saving))) put(name, null);
    };
  }, [name]);

  const saveNewest = useCallback((value: unknown) => latest.current.save(value as T), []);
  const set = useCallback(
    (value: T) => type(name, value, { save: saveNewest, userId, ready: latest.current.ready(value) }),
    [name, saveNewest, userId]
  );
  const retry = useCallback(() => {
    if (!jobs[name]) return;
    jobs[name].save = saveNewest;
    void run(name);
  }, [name, saveNewest]);

  return {
    value: draft ? (draft.value as T) : live,
    state: draft?.state,
    set,
    flush: useCallback(() => flush(name), [name]),
    retry,
    discard: useCallback(() => discardDrafts(name), [name]),
  };
}
