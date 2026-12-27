"use client";

import { Chip } from "@/components/retro";
import type { DraftState } from "@/lib/drafts";

interface DraftLike {
  state: DraftState | undefined;
  retry: () => void;
  discard: () => void;
}

/** Says whether what was typed has been saved, with a way out when it couldn't be. */
export function DraftStatus({ of }: { of: DraftLike[] }) {
  const failed = of.filter((draft) => draft.state === "failed");
  if (failed.length) {
    return (
      <div role="alert" className="mx-[3px] mt-3 border-3 border-late p-3">
        <p className="text-body-md">This isn&apos;t saved yet. What you typed is safe on this device.</p>
        <div className="mt-3 flex flex-wrap gap-3 p-[3px]">
          <Chip icon="loop" onClick={() => failed.forEach((draft) => draft.retry())}>
            Try again
          </Chip>
          <Chip onClick={() => failed.forEach((draft) => draft.discard())}>Undo my typing</Chip>
        </div>
      </div>
    );
  }
  const busy = of.some((draft) => draft.state === "waiting" || draft.state === "saving");
  return (
    <p role="status" className="mt-2 font-pixel text-pixel-sm text-dim">
      {busy ? "Saving..." : "Saves as you go"}
    </p>
  );
}
