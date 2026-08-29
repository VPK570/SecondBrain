"use client";

import { BlockNoteViewRaw, useCreateBlockNote } from "@blocknote/react";
import "@blocknote/react/style.css";

interface BlockNoteEditorProps {
  initialContent: string;
  onChange: (json: string) => void;
}

// ponytail: split into its own chunk so the heavy editor isn't in the
// tasks/projects initial bundles (next/dynamic handles the split).
export default function BlockNoteEditor({ initialContent, onChange }: BlockNoteEditorProps) {
  const parsed = initialContent ? JSON.parse(initialContent) : [];
  const blocks = parsed.length > 0 ? parsed : undefined;
  const editor = useCreateBlockNote({ initialContent: blocks });

  return (
    <BlockNoteViewRaw
      editor={editor}
      onChange={() => onChange(JSON.stringify(editor.document))}
      theme="dark"
      className="min-h-[400px]"
    />
  );
}
