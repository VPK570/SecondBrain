import { useState } from "react";
import clsx from "clsx";
import { Chip, IconButton } from "@/components/retro";
import { shorten } from "@/lib/noteText";
import type { InboxItem } from "@/lib/queries";
import { timeAgo } from "@/lib/timeAgo";

export type InboxChoice = "task" | "note" | "ai" | "delete";

const FROM: Record<InboxItem["source"], string> = {
  typed: "Typed",
  voice: "Said",
  share: "Shared",
  import: "Imported",
  ai: "Sorted by AI",
};

/** Text longer than this starts folded. */
const LONG = 280;

export interface InboxCardProps {
  item: InboxItem;
  canAskAi: boolean;
  busy: boolean;
  onChoose: (choice: InboxChoice) => void;
}

/** One thing to sort, with the choices right under it. */
export function InboxCard({ item, canAskAi, busy, onChoose }: InboxCardProps) {
  const [isUnfolded, setUnfolded] = useState(false);
  const isLong = item.body.length > LONG || item.body.split("\n").length > 6;
  const name = shorten(item.body.trim().split("\n")[0], 60);

  return (
    <li aria-busy={busy || undefined} className="border-b-3 border-line py-3.5">
      <div className="flex items-start gap-1">
        <p
          className={clsx(
            "min-w-0 flex-1 whitespace-pre-wrap break-words text-row",
            isLong && !isUnfolded && "line-clamp-5"
          )}
        >
          {item.body.trim()}
        </p>
        <IconButton
          icon="trash"
          label={`Delete ${name}`}
          disabled={busy}
          className="-my-2 -mr-2.5 text-late"
          onClick={() => onChoose("delete")}
        />
      </div>
      <div className="flex min-h-[28px] items-center gap-3 text-sub text-dim">
        <span>
          {FROM[item.source] ?? "Saved"} {timeAgo(item.created_at)}
        </span>
        {isLong && (
          <button
            type="button"
            aria-expanded={isUnfolded}
            onClick={() => setUnfolded(!isUnfolded)}
            className="min-h-[44px] px-2 text-ink underline"
          >
            {isUnfolded ? "Show less" : "Show all"}
          </button>
        )}
      </div>
      <div role="group" aria-label={`Sort ${name}`} className="mt-1.5 flex flex-wrap items-center gap-3 p-[3px]">
        <Chip icon="check" disabled={busy} onClick={() => onChoose("task")}>
          Task
        </Chip>
        <Chip icon="note" disabled={busy} onClick={() => onChoose("note")}>
          Note
        </Chip>
        {canAskAi && (
          <Chip disabled={busy} onClick={() => onChoose("ai")}>
            Sort with AI
          </Chip>
        )}
      </div>
    </li>
  );
}
