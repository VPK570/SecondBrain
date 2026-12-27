"use client";

import { useState } from "react";
import { Button, Sheet } from "@/components/retro";

export interface Removal {
  /** Such as "Delete this topic?". */
  title: string;
  name: string;
  /** What else goes with it. */
  text: string;
  run: () => Promise<boolean>;
}

interface FormButtonsProps {
  saveLabel: string;
  canSave: boolean;
  saving: boolean;
  /** Only for something that already exists. */
  removal?: Removal;
  onClose: () => void;
}

/** Save, and Delete with a question first. Goes at the end of a form in the study sheet. */
export function FormButtons({ saveLabel, canSave, saving, removal, onClose }: FormButtonsProps) {
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function remove() {
    if (!removal) return;
    setDeleting(true);
    const ok = await removal.run();
    setDeleting(false);
    if (!ok) return;
    setAsking(false);
    onClose();
  }

  return (
    <>
      <div className="mx-[3px] mb-[3px] mt-6 flex flex-wrap gap-3">
        <Button type="submit" variant="main" className="flex-1" disabled={!canSave} busy={saving}>
          {saveLabel}
        </Button>
        {removal && (
          <Button variant="danger" onClick={() => setAsking(true)}>
            Delete
          </Button>
        )}
      </div>
      {removal && (
        <Sheet open={asking} onClose={() => setAsking(false)} title={removal.title}>
          <p className="break-words text-[19px]">{removal.name}</p>
          <p className="mt-2 text-body-md text-dim">{removal.text}</p>
          <div className="mx-[3px] mb-[3px] mt-6 flex flex-wrap gap-3">
            <Button variant="main" className="flex-1" onClick={() => setAsking(false)}>
              Keep it
            </Button>
            <Button variant="danger" busy={deleting} onClick={() => void remove()}>
              Delete
            </Button>
          </div>
        </Sheet>
      )}
    </>
  );
}
