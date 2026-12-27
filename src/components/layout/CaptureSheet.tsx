"use client";

import { useEffect, useRef, useState } from "react";
import { Sheet } from "@/components/retro/Sheet";
import { SmartBox } from "@/components/smart/SmartBox";
import type { Turn } from "@/components/smart/useSmart";
import { useUser } from "@/lib/session";

interface CaptureSheetProps {
  open: boolean;
  onClose: () => void;
  /** Text to start with, from useCapture().open(text). */
  initialText?: string;
}

/** The smart box. What was typed and said stays while the app is open, and is never stored. */
export function CaptureSheet({ open, onClose, initialText }: CaptureSheetProps) {
  const { id: userId } = useUser();
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);

  useEffect(() => {
    if (open && initialText) setDraft(initialText);
  }, [open, initialText]);

  return (
    <Sheet open={open} onClose={onClose} title="Ask Tikk" full initialFocus={inputRef}>
      <SmartBox
        userId={userId}
        draft={draft}
        setDraft={setDraft}
        turns={turns}
        setTurns={setTurns}
        inputRef={inputRef}
        onClose={onClose}
      />
    </Sheet>
  );
}
