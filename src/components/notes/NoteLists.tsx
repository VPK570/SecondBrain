import { IconButton, Section } from "@/components/retro";
import { useRowLimit } from "@/components/tasks/useRowLimit";
import { dayKey } from "@/lib/dates";
import { notePreview, noteTitle, type ListedNote } from "@/lib/noteText";
import { dayName } from "@/lib/taskWhen";

export interface NoteListsProps {
  /** In the order to show them. */
  notes: ListedNote[];
  onOpen: (note: ListedNote) => void;
  onPin: (note: ListedNote) => void;
}

/** Pinned notes as cards, the others as rows. */
export function NoteLists({ notes, onOpen, onPin }: NoteListsProps) {
  const { limit, endRef } = useRowLimit();
  const pinned = notes.filter((note) => note.pinned);
  const recent = notes.filter((note) => !note.pinned && !note.found_again);
  const found = notes.filter((note) => !note.pinned && note.found_again);
  const foundLimit = limit - recent.length;
  const rows = (list: ListedNote[]) =>
    list.map((note) => <NoteRow key={note.id} note={note} onOpen={() => onOpen(note)} onPin={() => onPin(note)} />);

  return (
    <>
      {pinned.length > 0 && (
        <Section title="Pinned">
          <ul className="grid grid-cols-2 gap-3.5 px-[3px] pb-[3px] pt-1.5 md:grid-cols-3">
            {pinned.map((note) => (
              <PinCard key={note.id} note={note} onOpen={() => onOpen(note)} />
            ))}
          </ul>
        </Section>
      )}
      {recent.length > 0 && (
        <Section title="Recent">
          <ul>{rows(recent.slice(0, limit))}</ul>
        </Section>
      )}
      {found.length > 0 && foundLimit > 0 && (
        <Section title="Found again">
          <p className="text-[15px] text-dim">Notes you kept earlier that no screen was showing.</p>
          <ul>{rows(found.slice(0, foundLimit))}</ul>
        </Section>
      )}
      {recent.length + found.length > limit && <div ref={endRef} />}
    </>
  );
}

const Unsaved = () => <span className="font-pixel text-pixel-sm">Not saved yet</span>;

function PinCard({ note, onOpen }: { note: ListedNote; onOpen: () => void }) {
  return (
    <li className="min-w-0">
      <button
        type="button"
        onClick={onOpen}
        className="pixel-box pixel-ink flex h-full min-h-[150px] w-full flex-col gap-1.5 bg-note p-3.5 text-left text-on-fill transition-transform duration-75 active:translate-y-[3px]"
      >
        <span className="line-clamp-3 w-full break-words font-title text-card">{noteTitle(note)}</span>
        <span className="line-clamp-4 w-full break-words text-[15px] leading-[1.4]">{notePreview(note)}</span>
        {note.unsaved && <Unsaved />}
      </button>
    </li>
  );
}

function NoteRow({ note, onOpen, onPin }: { note: ListedNote; onOpen: () => void; onPin: () => void }) {
  const title = noteTitle(note);
  const preview = notePreview(note);
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_44px] items-center border-b-3 border-line">
      <button type="button" onClick={onOpen} className="min-w-0 py-[11px] text-left">
        <span className="line-clamp-2 break-words text-[17px] font-bold leading-[1.25]">{title}</span>
        <span className="block truncate text-[15px] text-dim">
          {note.unsaved ? (
            <span className="text-late">
              <Unsaved />
            </span>
          ) : (
            dayName(dayKey(new Date(note.updated_at)))
          )}
          {preview && `, ${preview}`}
        </span>
      </button>
      {/* Pinning is kept with the note, so it needs to be saved first. */}
      {!note.unsaved && (
        <IconButton
          icon="pin"
          label={`Pin ${title}`}
          aria-pressed={note.pinned}
          filled={note.pinned}
          onClick={onPin}
        />
      )}
    </li>
  );
}
