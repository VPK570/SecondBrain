"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { onAction, type PhoneAction } from "@/lib/native";
import { afterStep, stepsFor, type PressLists } from "@/lib/native/presses";
import { saveStep } from "./saveStep";

// The phone hands over each press once. So they are kept here until they are saved,
// also when the app is closed or offline. Only ids and times, no text.
const KEY = "sb-presses:v1:";
const MAX = 200;
const MAX_AGE_MS = 30 * 24 * 60 * 60_000;

/** How long to wait after each failure. After the last one the press is dropped: the user has seen the messages. */
const RETRY_MS = [1, 5, 15, 60].map((minutes) => minutes * 60_000);

function readPresses(userId: string): PhoneAction[] {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(KEY + userId) ?? "[]");
    return Array.isArray(saved) ? (saved as PhoneAction[]).filter((press) => press?.at > Date.now() - MAX_AGE_MS) : [];
  } catch {
    return [];
  }
}

function writePresses(userId: string, presses: PhoneAction[]) {
  try {
    if (presses.length) window.localStorage.setItem(KEY + userId, JSON.stringify(presses.slice(-MAX)));
    else window.localStorage.removeItem(KEY + userId);
  } catch {
    // Storage is blocked: they last as long as the app is open.
  }
}

const same = (a: PhoneAction, b: PhoneAction) =>
  a.at === b.at && a.id === b.id && a.action === b.action && a.kind === b.kind;

/**
 * Saves the buttons pressed in notifications, in order and each one once.
 * Returns the ones that are still waiting, so the phone's plan can count them.
 * `unreachable` means the lists couldn't be refreshed, so it isn't the press that fails.
 */
export function usePresses(userId: string, lists: PressLists, unreachable: boolean): PhoneAction[] {
  const [waiting, setWaiting] = useState(() => readPresses(userId));
  const [turn, setTurn] = useState(0);
  const saving = useRef(false);
  const failures = useRef(0);
  const notBefore = useRef(0);
  const outOfReach = useRef(unreachable);
  outOfReach.current = unreachable;

  // In storage first: what is there survives, whatever happens to this component.
  const change = useCallback(
    (edit: (presses: PhoneAction[]) => PhoneAction[]) => {
      const next = edit(readPresses(userId));
      writePresses(userId, next);
      setWaiting(next);
    },
    [userId]
  );

  useEffect(() => onAction((press) => change((presses) => presses.concat(press))), [change]);

  useEffect(() => {
    const onOnline = () => {
      notBefore.current = 0;
      setTurn((n) => n + 1);
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  useEffect(() => {
    if (saving.current || !waiting.length || navigator.onLine === false) return;
    const pause = notBefore.current - Date.now();
    if (pause > 0) {
      const timer = setTimeout(() => setTurn((n) => n + 1), pause);
      return () => clearTimeout(timer);
    }
    if (stepsFor(waiting[0], lists, new Date()) === "wait") return;

    /** Works through the presses until one has to wait. False if one couldn't be saved. */
    async function saveAll(): Promise<boolean> {
      let have = lists;
      for (const press of waiting) {
        const steps = stepsFor(press, have, new Date());
        if (steps === "wait") return true;
        for (const step of steps) {
          const saved = await saveStep(userId, step);
          if (!saved) return false;
          have = afterStep(have, step, typeof saved === "object" ? saved : undefined);
        }
        failures.current = 0;
        change((presses) => presses.filter((p) => !same(p, press)));
      }
      return true;
    }

    saving.current = true;
    saveAll()
      .catch(() => false)
      .then((ok) => {
        saving.current = false;
        if (!ok) {
          const wait = RETRY_MS[failures.current];
          if (wait || outOfReach.current) {
            notBefore.current = Date.now() + (wait ?? RETRY_MS[RETRY_MS.length - 1]);
            failures.current++;
          } else {
            failures.current = 0;
            change((presses) => presses.slice(1));
          }
        }
        // Others may have arrived in the meantime.
        setTurn((n) => n + 1);
      });
  }, [userId, waiting, lists, turn, change]);

  return waiting;
}
