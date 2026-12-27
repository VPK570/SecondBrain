"use client";

import { useLayoutEffect, type KeyboardEvent, type RefObject } from "react";
import { IconButton } from "@/components/retro";
import type { useVoice } from "./useVoice";

const MAX_HEIGHT = 148;

interface SayBarProps {
  value: string;
  onChange: (text: string) => void;
  /** `close`: Ctrl or Cmd was held, so the box can go once it is sent. */
  onSend: (close: boolean) => void;
  busy: boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  /** The id of the line that says what will happen. */
  describedBy: string;
  voice: ReturnType<typeof useVoice>;
}

/** The input at the bottom: talk, type, send. */
export function SayBar({ value, onChange, onSend, busy, inputRef, describedBy, voice }: SayBarProps) {
  const quiet = voice.phase === "off";

  useLayoutEffect(() => {
    const box = inputRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, MAX_HEIGHT)}px`;
  }, [value, inputRef, quiet]);

  function onKeyDown(event: KeyboardEvent) {
    // Enter also ends a word in Japanese, Chinese and Korean keyboards.
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    onSend(event.metaKey || event.ctrlKey);
  }

  if (!quiet) {
    const listening = voice.phase === "listening";
    return (
      <div className="pixel-box m-[3px] flex shrink-0 items-center gap-1.5 bg-panel p-[5px]">
        <IconButton icon="x" label="Cancel" className="h-12 w-12" onClick={voice.cancel} disabled={voice.phase === "writing"} />
        <div className="min-w-0 flex-1 px-2 font-pixel text-pixel-lg">
          <p role="status">{listening ? "Listening" : voice.phase === "asking" ? "Allow the microphone to start" : "Writing it down"}</p>
          {listening && (
            <span className="mt-1 block h-1.5 bg-bg" aria-hidden="true">
              <span ref={voice.meterRef} className="block h-full w-0 bg-task" />
            </span>
          )}
        </div>
        {listening && (
          <>
            {voice.seconds > 0 && <span className="font-pixel text-pixel tabular-nums text-dim">0:{String(voice.seconds).padStart(2, "0")}</span>}
            <IconButton icon="stop" filled label="Done talking" className="h-12 w-12 bg-task text-on-fill" onClick={voice.stop} />
          </>
        )}
      </div>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSend(false);
      }}
      className="pixel-box m-[3px] flex shrink-0 items-end gap-1.5 bg-panel p-[5px] focus-within:pixel-task"
    >
      <IconButton icon="mic" label="Speak" className="h-12 w-12" onClick={voice.start} disabled={busy} />
      <textarea
        ref={inputRef}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={onKeyDown}
        rows={1}
        enterKeyHint="send"
        autoComplete="off"
        aria-label="Type or talk"
        aria-describedby={describedBy}
        placeholder="Type or talk"
        className="min-h-12 min-w-0 flex-1 resize-none bg-transparent px-2 py-3 font-body text-[17px] leading-6 text-ink outline-none placeholder:text-dim"
      />
      <IconButton type="submit" icon="up" label="Send" className="h-12 w-12 bg-task text-on-fill" disabled={busy || !value.trim()} />
    </form>
  );
}
