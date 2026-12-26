"use client";

import type { ReactNode } from "react";
import type { LoadError, RowsState } from "@/lib/rows";
import { Button, ButtonLink } from "./Button";
import { Mon, type MonName } from "./Mon";

/** The part of RowsState this needs, so lists of any type can be mixed. */
export type Loadable = Pick<RowsState<unknown>, "status" | "stale" | "error" | "retry">;

export interface LoadStateProps {
  /** Every list the children use. */
  of: Loadable[];
  /** Rows in the grey placeholder. */
  rows?: number;
  /** Your own placeholder. */
  skeleton?: ReactNode;
  children: ReactNode;
}

const titles: Record<LoadError["kind"], string> = {
  offline: "You are offline",
  "signed-out": "You are signed out",
  "needs-migration": "The database needs an update",
  unknown: "This did not load",
};

/**
 * Shows a placeholder, an error with "Try again", or the children. When the
 * children are showing saved data because a refresh failed, a strip above says so.
 */
export function LoadState({ of, rows = 4, skeleton, children }: LoadStateProps) {
  const failed = of.filter((state) => state.status === "error");
  if (failed.length) {
    return <LoadFailed error={failed[0].error} retry={() => failed.forEach((state) => state.retry())} />;
  }
  if (of.some((state) => state.status === "loading")) {
    return (
      <div role="status">
        <span className="sr-only">Loading</span>
        {skeleton ?? <Skeleton rows={rows} />}
      </div>
    );
  }
  const stale = of.filter((state) => state.stale);
  return (
    <>
      {stale.length > 0 && <SavedStrip error={stale[0].error} retry={() => stale.forEach((state) => state.retry())} />}
      {children}
    </>
  );
}

function LoadFailed({ error, retry }: { error: LoadError | null; retry: () => void }) {
  const kind = error?.kind ?? "unknown";
  return (
    <div role="alert" className="flex items-start gap-3.5 px-[18px] py-6">
      <Mon name="tock" size={64} />
      <div className="min-w-0 flex-1">
        <p className="font-title text-section">{titles[kind]}</p>
        {error?.message && <p className="mt-1.5 break-words text-body-md text-dim">{error.message}</p>}
        {error?.migration && (
          <p className="mt-1.5 break-words font-pixel text-pixel-sm text-task-ink">{error.migration}</p>
        )}
        <div className="ml-[3px] mt-4">
          {kind === "signed-out" ? (
            <ButtonLink variant="main" href="/login">
              Sign in
            </ButtonLink>
          ) : (
            <Button variant="main" icon="loop" onClick={retry}>
              Try again
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

function SavedStrip({ error, retry }: { error: LoadError | null; retry: () => void }) {
  const reason =
    error?.kind === "offline"
      ? "You are offline."
      : error?.kind === "needs-migration"
        ? error.message
        : "Couldn't refresh.";
  return (
    <div
      role="status"
      className="mx-[18px] mt-3 flex items-center gap-3 border-3 border-line bg-panel py-1 pl-3 font-pixel text-pixel-sm"
    >
      <span className="min-w-0 flex-1 break-words py-1.5">{reason} Showing saved data.</span>
      <button type="button" onClick={retry} className="min-h-[44px] shrink-0 px-3 text-pixel text-task-ink">
        Try again
      </button>
    </div>
  );
}

function Skeleton({ rows }: { rows: number }) {
  return (
    <div aria-hidden="true" className="animate-pulse px-[18px] py-3">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex min-h-[56px] items-center gap-5 px-2">
          <span className="h-7 w-7 shrink-0 bg-panel" />
          <span className="flex-1">
            <span className="block h-4 bg-panel" style={{ width: `${75 - (i % 3) * 15}%` }} />
            <span className="mt-2 block h-3 w-1/3 bg-panel" />
          </span>
        </div>
      ))}
    </div>
  );
}

export interface EmptyProps {
  mon?: MonName;
  /** One line. */
  children: ReactNode;
  /** A button under the line. */
  action?: ReactNode;
}

/** For a list that loaded and really has nothing in it. */
export function Empty({ mon = "tikk", children, action }: EmptyProps) {
  return (
    <div className="flex items-center gap-3.5 py-4">
      <Mon name={mon} size={56} />
      <div className="min-w-0 flex-1">
        <p className="text-body-lg text-dim">{children}</p>
        {action && <div className="ml-[3px] mt-3">{action}</div>}
      </div>
    </div>
  );
}
