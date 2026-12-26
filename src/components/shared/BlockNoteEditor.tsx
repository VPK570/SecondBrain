"use client";

import { useRef, useState } from "react";
import { BlockNoteViewRaw, useCreateBlockNote } from "@blocknote/react";
import "@blocknote/react/style.css";

interface BlockNoteEditorProps {
  // ponytail: Supabase returns jsonb as an already-parsed object/array, not a
  // string, so accept both and normalize below.
  initialContent: unknown;
  onChange: (json: string) => void;
}

// ponytail: content/notes are jsonb — already an object/array at runtime, not a
// JSON string. Coerce safely; never JSON.parse an object.
function parseInitial(value: unknown): unknown[] {
  if (value == null || value === "") return [];
  let v: unknown = value;
  if (typeof value === "string") {
    try {
      v = JSON.parse(value);
    } catch {
      return [];
    }
  }
  return Array.isArray(v) ? v : [];
}

// ponytail: split into its own chunk so the heavy editor isn't in the
// tasks/projects initial bundles (next/dynamic handles the split).
//
// The text may first come from this device's saved copy and be refreshed a
// moment later. Until the first keystroke the newer text replaces the older one,
// or the next edit would overwrite it. After that the open editor is left alone.
export default function BlockNoteEditor({ initialContent, onChange }: BlockNoteEditorProps) {
  const edited = useRef(false);
  const incoming = JSON.stringify(parseInitial(initialContent));
  const [shown, setShown] = useState(incoming);
  if (!edited.current && shown !== incoming) setShown(incoming);

  return (
    <Editor
      key={shown}
      initialContent={shown}
      onChange={(json) => {
        edited.current = true;
        onChange(json);
      }}
    />
  );
}

function Editor({ initialContent, onChange }: BlockNoteEditorProps) {
  const parsed = parseInitial(initialContent);
  const blocks = parsed.length > 0 ? parsed : undefined;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const editor = useCreateBlockNote({ initialContent: blocks as any });

  return (
    <BlockNoteViewRaw
      editor={editor}
      onChange={() => onChange(JSON.stringify(editor.document))}
      theme="dark"
      className="min-h-[400px]"
    />
  );
}
