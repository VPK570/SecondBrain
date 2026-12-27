"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { Button, Chip, Field, Icon, Sheet } from "@/components/retro";
import { detailsToContent } from "@/lib/ai/apply";
import { closeNote, dropNote, useOpenNote } from "@/lib/noteDrafts";
import type { NoteSaver } from "@/lib/noteSaver";
import { deleteNote, updateNote, type Note } from "@/lib/notes";
import { BODY_MAX, findLinks, noteAsText, noteTitle, textToTask, TITLE_MAX } from "@/lib/noteText";
import { createTask } from "@/lib/taskActions";
import { showToast, toast } from "@/lib/toast";
import { NoteStatus } from "./NoteStatus";

/** Pins or unpins, with Undo. */
export async function pinNote(userId: string, note: Note) {
  const pinned = !note.pinned;
  const saved = await updateNote(userId, note, { pinned });
  if (!saved) return;
  toast.undo(pinned ? "Pinned to the top" : "Unpinned", () => void updateNote(userId, saved, { pinned: !pinned }), "note");
}

interface NoteSheetProps {
  userId: string;
  /** The note that is open, or null. */
  saver: NoteSaver | null;
  /** Its row in the list, once it has one. */
  note: Note | undefined;
  onClose: () => void;
}

/** One note over the whole height. It saves by itself. Keep it mounted, so it can slide away. */
export function NoteSheet({ userId, saver, note, onClose }: NoteSheetProps) {
  const titleRef = useRef<HTMLInputElement>(null);
  // A new note starts with the keyboard up. An old one may only be read.
  // Decided once: Sheet moves the focus again when this changes.
  const isNew = useMemo(() => saver !== null && !saver.view().onServer, [saver]);

  function close() {
    if (saver) closeNote(saver);
    onClose();
  }

  return (
    <Sheet open={saver !== null} onClose={close} title="Note" full initialFocus={isNew ? titleRef : undefined}>
      {saver && <NoteEditor key={saver.id} userId={userId} saver={saver} note={note} titleRef={titleRef} onClose={close} />}
    </Sheet>
  );
}

interface NoteEditorProps {
  userId: string;
  saver: NoteSaver;
  note: Note | undefined;
  titleRef: RefObject<HTMLInputElement | null>;
  onClose: () => void;
}

function NoteEditor({ userId, saver, note, titleRef, onClose }: NoteEditorProps) {
  const open = useOpenNote(saver);
  const { title, body } = open;
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const links = useLinks(body);
  const isBlank = !title.trim() && !body.trim();

  useEffect(() => {
    if (note) saver.incoming(note);
  }, [saver, note]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(noteAsText(open));
      toast.success("Copied");
    } catch {
      toast.error("Couldn't copy. Select the text and copy it yourself.");
    }
  }

  async function makeTask() {
    setBusy(true);
    const { title: name, details } = textToTask(open);
    const content = detailsToContent(details) as unknown as string | null;
    await createTask(userId, content ? { title: name, content } : { title: name }, {
      successMsg: "Added to your tasks. The note stays here.",
    });
    setBusy(false);
  }

  async function remove() {
    setBusy(true);
    const isStored = await dropNote(saver.id);
    setSure(false);
    onClose();
    if (!isStored || (await deleteNote(userId, saver))) showToast("success", "Note deleted", { who: "note" });
  }

  return (
    <>
      <Field
        ref={titleRef}
        label="Title"
        className="mt-1"
        value={title}
        maxLength={TITLE_MAX}
        enterKeyHint="next"
        onChange={(e) => saver.type({ title: e.target.value, body })}
        onKeyDown={(e) => {
          if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          bodyRef.current?.focus();
        }}
      />
      <Field
        as="textarea"
        ref={bodyRef}
        label="Note"
        // Fills the sheet: the label and the box stretch with the wrapper.
        className="mt-4 flex min-h-[256px] flex-1 flex-col [&>label]:flex [&>label]:flex-1 [&>label]:flex-col [&_textarea]:flex-1"
        value={body}
        maxLength={BODY_MAX}
        hint={body.length >= BODY_MAX ? "This note is full. Start a new one for the rest." : undefined}
        onChange={(e) => saver.type({ title, body: e.target.value })}
      />
      <NoteStatus open={open} saver={saver} onClose={onClose} />

      {links.length > 0 && (
        <ul aria-label="Links in this note" className="mt-1 shrink-0">
          {links.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-[44px] items-center gap-2.5 text-[15px] text-event-ink underline"
              >
                <Icon name="link" size={18} />
                <span className="min-w-0 truncate">{link.label}</span>
              </a>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-2 flex shrink-0 flex-wrap gap-3 p-[3px]">
        {note && (
          <Chip icon="pin" pressed={note.pinned} onClick={() => void pinNote(userId, note)}>
            {note.pinned ? "Pinned" : "Pin"}
          </Chip>
        )}
        <Chip disabled={isBlank} onClick={() => void copy()}>
          Copy
        </Chip>
        <Chip icon="check" disabled={isBlank || busy} onClick={() => void makeTask()}>
          Make a task
        </Chip>
      </div>
      <div className="mx-[3px] mb-[3px] mt-4 flex shrink-0 flex-wrap gap-3">
        <Button variant="main" className="flex-1" onClick={onClose}>
          Done
        </Button>
        {(open.onServer || !isBlank) && (
          <Button variant="danger" onClick={() => setSure(true)}>
            Delete
          </Button>
        )}
      </div>

      <Sheet open={sure} onClose={() => setSure(false)} title="Delete this note?">
        <p className="break-words text-[19px]">{noteTitle(open)}</p>
        <div className="mx-[3px] mb-[3px] mt-6 flex gap-3">
          <Button variant="main" className="flex-1" onClick={() => setSure(false)}>
            Keep it
          </Button>
          <Button variant="danger" busy={busy} onClick={() => void remove()}>
            Delete
          </Button>
        </div>
      </Sheet>
    </>
  );
}

/** A text box can't have links in it, so they are listed below it. Looked for after typing, not during. */
function useLinks(body: string) {
  const text = useDeferredValue(body);
  return useMemo(() => findLinks(text), [text]);
}
