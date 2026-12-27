import { dismissToast, getToasts, subscribeToasts, type ToastItem } from "@/lib/toast";

export interface Quiet<T> {
  value: T;
  /** What the Undo buttons on the hidden messages would have done, all together. */
  undo?: () => void;
}

/**
 * Runs one of the app's write helpers without its "Done [Undo]" message, for a
 * place that shows the result and the Undo itself. Problems are still shown,
 * unless `errors` hides them because there is a second way to save it.
 */
export async function quietly<T>(work: () => Promise<T>, { errors = false } = {}): Promise<Quiet<T>> {
  let last = getToasts().reduce((max, { id }) => Math.max(max, id), 0);
  const undos: (() => void)[] = [];
  const stop = subscribeToasts((items: ToastItem[]) => {
    const fresh = items.filter(({ id }) => id > last);
    if (!fresh.length) return;
    last = Math.max(...fresh.map(({ id }) => id));
    fresh.forEach(({ id, kind, action }) => {
      if (kind === "info" || (kind === "error" && !errors)) return;
      if (action?.label === "Undo") undos.push(action.run);
      dismissToast(id);
    });
  });
  try {
    const value = await work();
    return { value, undo: undos.length ? () => undos.reverse().forEach((run) => run()) : undefined };
  } finally {
    stop();
  }
}
