// Tiny global toast store: callable from anywhere (hooks, helpers, event
// handlers) without React context. <Toaster /> subscribes and renders.

export type ToastKind = "success" | "error" | "info";

export interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}

type Listener = (items: ToastItem[]) => void;

let items: ToastItem[] = [];
let nextId = 1;
const listeners = new Set<Listener>();
const EMPTY: ToastItem[] = [];

function emit() {
  listeners.forEach((l) => l(items));
}

export function dismissToast(id: number) {
  const before = items.length;
  items = items.filter((t) => t.id !== id);
  if (items.length !== before) emit();
}

export function showToast(kind: ToastKind, message: string, durationMs = kind === "error" ? 6000 : 2500) {
  const id = nextId++;
  // Keep at most 3 on screen; newest last.
  items = [...items.slice(-2), { id, kind, message }];
  emit();
  if (durationMs > 0 && typeof window !== "undefined") {
    window.setTimeout(() => dismissToast(id), durationMs);
  }
  return id;
}

export const toast = {
  success: (m: string) => showToast("success", m),
  error: (m: string) => showToast("error", m),
  info: (m: string) => showToast("info", m),
};

export function subscribeToasts(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getToasts() {
  return items;
}

export function getServerToasts() {
  return EMPTY;
}

/** Test-only: reset store state. */
export function __resetToasts() {
  items = [];
  emit();
}
