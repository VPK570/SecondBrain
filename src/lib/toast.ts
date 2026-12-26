// Tiny global toast store: callable from anywhere (hooks, helpers, event
// handlers) without React context. <Toaster /> subscribes and renders.

export type ToastKind = "success" | "error" | "info";

export interface ToastAction {
  label: string;
  run: () => void;
}

/** Whose creature shows on the toast: Tikk, Tock, Potto or Scribb. */
export type ToastWho = "task" | "event" | "habit" | "note";

export interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
  action?: ToastAction;
  who?: ToastWho;
}

export interface ToastOptions {
  /** 0 keeps it until it is dismissed. */
  durationMs?: number;
  /** A button on the toast. It runs once, then the toast goes away. */
  action?: ToastAction;
  who?: ToastWho;
}

type Listener = (items: ToastItem[]) => void;

const UNDO_MS = 6000;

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

export function showToast(kind: ToastKind, message: string, opts: ToastOptions = {}) {
  const id = nextId++;
  const { action, who, durationMs = kind === "error" ? 6000 : 2500 } = opts;
  let used = false;
  const item: ToastItem = { id, kind, message, who };
  if (action) {
    item.action = {
      label: action.label,
      run: () => {
        if (used) return;
        used = true;
        dismissToast(id);
        action.run();
      },
    };
  }
  // Keep at most 3 on screen; newest last.
  items = [...items.slice(-2), item];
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
  /** "Task done [Undo]", for 6 seconds. */
  undo: (m: string, run: () => void, who?: ToastWho) =>
    showToast("success", m, { durationMs: UNDO_MS, action: { label: "Undo", run }, who }),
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
