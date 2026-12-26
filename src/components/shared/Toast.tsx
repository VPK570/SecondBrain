"use client";

import { useSyncExternalStore } from "react";
import { IconButton, kinds, Mon } from "@/components/retro";
import { dismissToast, getServerToasts, getToasts, subscribeToasts, type ToastItem } from "@/lib/toast";

function ToastBox({ toast }: { toast: ToastItem }) {
  const isError = toast.kind === "error";
  return (
    <div
      className={`pixel-box pointer-events-auto mt-3 flex min-h-[58px] w-full animate-pixel-in items-center gap-2.5 bg-white py-[7px] pl-2.5 pr-[7px] font-pixel text-pixel text-on-fill ${
        isError ? "[--b:rgb(var(--coral))]" : "pixel-task"
      }`}
    >
      <Mon name={kinds[toast.who ?? "task"].mon} size={40} className="animate-hop-once" />
      <p className="min-w-0 flex-1 break-words">{toast.message}</p>
      {toast.action ? (
        <button
          type="button"
          onClick={toast.action.run}
          className="min-h-[44px] shrink-0 bg-on-fill px-3.5 text-white"
        >
          {toast.action.label}
        </button>
      ) : (
        <IconButton icon="x" label="Dismiss" onClick={() => dismissToast(toast.id)} />
      )}
    </div>
  );
}

/** Messages above the bottom bar. Both regions stay on the page, or screen readers would miss the first message. */
export function Toaster() {
  const toasts = useSyncExternalStore(subscribeToasts, getToasts, getServerToasts);
  const region = (live: "polite" | "assertive", list: ToastItem[]) => (
    <div aria-live={live} className="w-full max-w-[420px]">
      {list.map((toast) => (
        <ToastBox key={toast.id} toast={toast} />
      ))}
    </div>
  );

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(94px+env(safe-area-inset-bottom,0px))] z-[60] flex flex-col items-center px-4 md:bottom-6">
      {region("polite", toasts.filter((t) => t.kind !== "error"))}
      {region("assertive", toasts.filter((t) => t.kind === "error"))}
    </div>
  );
}
