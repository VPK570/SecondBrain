"use client";

import { useSyncExternalStore } from "react";
import { AlertCircle, Check, Info, X } from "lucide-react";
import { dismissToast, getServerToasts, getToasts, subscribeToasts } from "@/lib/toast";

const styles = {
  success: "bg-secondary-container text-on-secondary-container",
  error: "bg-error-container text-on-error-container",
  info: "bg-surface-container-high text-on-surface",
} as const;

const icons = { success: Check, error: AlertCircle, info: Info } as const;

export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts, getServerToasts);
  if (toasts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed inset-x-0 z-[60] flex flex-col items-center gap-2 px-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom,0px))] md:bottom-6"
      aria-live="polite"
    >
      {toasts.map((t) => {
        const Icon = icons[t.kind];
        return (
          <div
            key={t.id}
            role={t.kind === "error" ? "alert" : "status"}
            className={`pointer-events-auto flex w-full max-w-sm items-start gap-2 rounded-xl px-3 py-2.5 shadow-lg ${styles[t.kind]}`}
          >
            <Icon className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="flex-1 font-body-sm text-body-sm">{t.message}</p>
            <button
              type="button"
              aria-label="Dismiss"
              onClick={() => dismissToast(t.id)}
              className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
