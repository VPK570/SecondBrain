"use client";

import { useCallback, useEffect, useState, type ComponentType } from "react";
import { Button } from "@/components/retro";

interface EditorProps {
  initialContent: unknown;
  onChange: (json: string) => void;
}

export interface LazyEditorProps {
  /** The blocks to edit. */
  value: unknown;
  onChange: (blocks: unknown[]) => void;
}

/**
 * Loads the rich text editor when it is first shown. If that fails, because the
 * phone is offline for example, it says so here instead of breaking the page.
 */
export function LazyEditor({ value, onChange }: LazyEditorProps) {
  const [Editor, setEditor] = useState<ComponentType<EditorProps> | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    import("@/components/shared/BlockNoteEditor").then(
      (module) => setEditor(() => module.default),
      () => setFailed(true)
    );
  }, []);
  useEffect(load, [load]);

  if (failed) {
    return (
      <div role="alert">
        <p className="text-body-md text-dim">The notes editor did not load. Check your connection.</p>
        <Button icon="loop" className="ml-[3px] mt-3" onClick={load}>
          Try again
        </Button>
      </div>
    );
  }
  if (!Editor) return <div role="status" aria-label="Loading the editor" className="mx-[3px] h-[200px] animate-pulse bg-panel" />;
  return (
    <div className="pixel-box mx-[3px] bg-panel py-3 focus-within:pixel-task">
      <Editor initialContent={value} onChange={(json) => onChange(JSON.parse(json) as unknown[])} />
    </div>
  );
}
