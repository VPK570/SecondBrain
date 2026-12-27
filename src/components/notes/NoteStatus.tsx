import type { ReactNode } from "react";
import { Chip } from "@/components/retro";
import { dropNote } from "@/lib/noteDrafts";
import type { NoteSaver, OpenNote } from "@/lib/noteSaver";
import { noteAsText } from "@/lib/noteText";

interface NoteStatusProps {
  open: OpenNote;
  saver: NoteSaver;
  onClose: () => void;
}

/** Whether the note is saved, and what to do when it isn't. */
export function NoteStatus({ open, saver, onClose }: NoteStatusProps) {
  if (open.state === "conflict") {
    return (
      <Problem text="This note was changed on another device too. It says:">
        <p className="mt-2 max-h-40 overflow-y-auto whitespace-pre-wrap break-words bg-panel p-3 text-[15px]">
          {(open.theirs && noteAsText(open.theirs)) || "Nothing. It is empty there."}
        </p>
        <Choices>
          <Chip onClick={() => void saver.keepMine()}>Keep what I typed</Chip>
          <Chip onClick={saver.takeTheirs}>Use the other one</Chip>
        </Choices>
      </Problem>
    );
  }
  if (open.state === "deleted") {
    return (
      <Problem text="This note was deleted on another device.">
        <Choices>
          <Chip onClick={() => void saver.keepMine()}>Save it again</Chip>
          <Chip danger onClick={() => void dropNote(saver.id).then(onClose)}>
            Let it go
          </Chip>
        </Choices>
      </Problem>
    );
  }
  if (open.state === "failed") {
    const kept = open.isKept ? "What you typed is safe on this device." : "Keep this open until it is saved.";
    return (
      <Problem text={`Not saved yet. ${kept}`}>
        {open.problem && <p className="mt-1 break-words text-sub text-dim">{open.problem}</p>}
        <Choices>
          <Chip icon="loop" onClick={() => void saver.flush()}>
            Try again
          </Chip>
        </Choices>
      </Problem>
    );
  }
  const words = { new: "Saves as you go", saving: "Saving...", saved: "Saved" }[open.state];
  return (
    <p className="mt-2 shrink-0 font-pixel text-pixel-sm text-dim">
      {open.state === "saved" && open.refreshed > 0 ? "Updated from your other device" : words}
    </p>
  );
}

function Problem({ text, children }: { text: string; children: ReactNode }) {
  return (
    <div role="alert" className="mx-[3px] mt-3 shrink-0 border-3 border-late p-3">
      <p className="text-body-md">{text}</p>
      {children}
    </div>
  );
}

const Choices = ({ children }: { children: ReactNode }) => (
  <div className="mt-3 flex flex-wrap gap-3 p-[3px]">{children}</div>
);
