"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FindBox } from "@/components/notes/FindBox";
import { NoteLists } from "@/components/notes/NoteLists";
import { NoteSheet, pinNote } from "@/components/notes/NoteSheet";
import { Button, Empty, LoadState, Page, PageTop, Section } from "@/components/retro";
import { closeNote, openNewNote, openNote, resumeNotes, useUnsavedNotes } from "@/lib/noteDrafts";
import type { NoteSaver } from "@/lib/noteSaver";
import { useNotes, type Note } from "@/lib/notes";
import { filterNotes, sortNotes, withUnsaved } from "@/lib/noteText";
import { useUser } from "@/lib/session";
import { toast } from "@/lib/toast";

/** How long a linked note may take to turn up in the list. */
const LINK_WAIT_MS = 6000;

export function NotesClient() {
  const { id: userId } = useUser();
  const state = useNotes(userId);
  const unsaved = useUnsavedNotes();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<NoteSaver | null>(null);

  const all = useMemo(() => sortNotes(withUnsaved(state.notes, unsaved)), [state.notes, unsaved]);
  const shown = useMemo(() => filterNotes(all, query), [all, query]);
  const text = query.trim();

  useEffect(() => resumeNotes(userId), [userId]);

  // Leaving the page with a note open saves it too.
  const openRef = useRef(open);
  openRef.current = open;
  useEffect(() => () => void (openRef.current && closeNote(openRef.current)), []);

  function show(saver: NoteSaver) {
    if (openRef.current && openRef.current !== saver) closeNote(openRef.current);
    setOpen(saver);
  }
  useLinkedNote(state.notes, (note) => show(openNote(userId, note)));

  const lists = (notes: typeof all) => (
    <NoteLists
      notes={notes}
      onOpen={(note) => show(openNote(userId, note))}
      onPin={(note) => void pinNote(userId, note)}
    />
  );
  const newNote = (title = "") => show(openNewNote(userId, { title, body: "" }));

  return (
    <Page>
      <PageTop title="Notes" />
      <div className="flex flex-col gap-[18px] px-[21px] pt-3.5 md:flex-row md:items-center">
        <FindBox
          label="Search notes"
          placeholder="Search notes"
          className="md:flex-1"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onClear={() => setQuery("")}
        />
        <Button kind="note" icon="plus" className="self-start md:self-auto" onClick={() => newNote()}>
          New note
        </Button>
      </div>

      {/* Text that is only on this device shows even when the list can't load. */}
      {state.status !== "ready" && unsaved.length > 0 && lists(shown)}
      <LoadState of={[state]}>
        {shown.length > 0 && lists(shown)}
        {all.length === 0 && (
          <Section>
            <Empty mon="scribb">No notes yet. Write down the first thing you want to remember.</Empty>
          </Section>
        )}
        {all.length > 0 && shown.length === 0 && (
          <Section>
            <Empty
              mon="scribb"
              action={
                <Button icon="plus" onClick={() => newNote(text)}>
                  Write it down
                </Button>
              }
            >
              No note matches that.
            </Empty>
          </Section>
        )}
      </LoadState>

      <NoteSheet
        userId={userId}
        saver={open}
        note={state.notes.filter((note) => note.id === open?.id)[0]}
        onClose={() => setOpen(null)}
      />
    </Page>
  );
}

/** Opens the note in /notes?id=… once it is in the list, and cleans the address so the same link works again. */
function useLinkedNote(notes: Note[], open: (note: Note) => void) {
  const linked = useSearchParams().get("id");
  const [wanted, setWanted] = useState<string | null>(null);

  useEffect(() => {
    if (!linked) return;
    setWanted(linked);
    // Not history.state: with it, Next.js wouldn't notice that the address changed.
    window.history.replaceState(null, "", "/notes");
  }, [linked]);

  const openLatest = useRef(open);
  openLatest.current = open;
  const note = wanted ? notes.filter((n) => n.id === wanted)[0] : undefined;
  useEffect(() => {
    if (!wanted) return;
    if (note) {
      setWanted(null);
      openLatest.current(note);
      return;
    }
    const timer = setTimeout(() => {
      setWanted(null);
      toast.info("That note isn't here any more.");
    }, LINK_WAIT_MS);
    return () => clearTimeout(timer);
  }, [wanted, note]);
}
