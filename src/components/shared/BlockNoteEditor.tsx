"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { BlockNoteViewRaw, useCreateBlockNote } from "@blocknote/react";
import "@blocknote/react/style.css";
import { toBlocks } from "@/lib/blockText";

interface BlockNoteEditorProps {
  /** Blocks from a jsonb column. They come from Supabase already parsed. */
  initialContent: unknown;
  /** Gets the new blocks as JSON after every change. */
  onChange: (json: string) => void;
}

/** What is on screen now, with "auto" already worked out. */
function useShownTheme(): "light" | "dark" {
  return useSyncExternalStore(
    (onChange) => {
      const observer = new MutationObserver(onChange);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      return () => observer.disconnect();
    },
    () => (document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark"),
    () => "dark" as const
  );
}

/**
 * The rich text editor. It is heavy, so load it through LazyEditor.
 *
 * The text may first come from this device's saved copy and be refreshed a
 * moment later. Until the first keystroke the newer text replaces the older one,
 * or the next edit would overwrite it. After that the open editor is left alone.
 */
export default function BlockNoteEditor({ initialContent, onChange }: BlockNoteEditorProps) {
  const edited = useRef(false);
  const incoming = JSON.stringify(toBlocks(initialContent));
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
  const theme = useShownTheme();
  const blocks = toBlocks(initialContent);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const editor = useCreateBlockNote({ initialContent: (blocks.length ? blocks : undefined) as any });

  return (
    <BlockNoteViewRaw
      editor={editor}
      onChange={() => onChange(JSON.stringify(editor.document))}
      theme={theme}
      // Its own font, colours and focus ring don't fit the box around it, and the wide side margin is for a menu we don't show.
      className="min-h-[200px] [&_.bn-default-styles]:!font-body [&_.bn-editor]:!bg-transparent [&_.bn-editor]:!px-3.5 [&_.bn-editor]:!text-inherit [&_.bn-editor]:!outline-none"
    />
  );
}
