// Whether the full-screen focus page is open. Any "Start" can open it, so it
// lives outside React: <ZenHost /> in the app shell shows it.

import { isWide } from "@/lib/useIsWide";

/** The timer it is open for, by task. A timer without a task has null. */
export interface ZenState {
  taskId: string | null;
}

let state: ZenState | null = null;
const listeners = new Set<() => void>();

function set(next: ZenState | null) {
  if (next === state) return;
  state = next;
  listeners.forEach((listener) => listener());
}

/** Opens it for a timer that is starting or running. Only a laptop has it: false means nothing opened. */
export function openZen(taskId: string | null): boolean {
  if (!isWide()) return false;
  set({ taskId });
  return true;
}

/** The timer keeps running. */
export const closeZen = () => set(null);

export const getZen = () => state;

export function subscribeZen(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
