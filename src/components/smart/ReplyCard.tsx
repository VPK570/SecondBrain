import type { ReactNode } from "react";
import clsx from "clsx";
import { Chip, kinds, Mon, type Kind } from "@/components/retro";
import { askText } from "@/lib/smart/describe";
import type { Outcome } from "@/lib/smart/run";
import type { ChangePlan, SavePlan } from "@/lib/smart/types";
import type { Reply, Turn } from "./useSmart";

/** `kind` fills it with that colour. Without it the card only says something. */
function Card({ kind, title, lines = [], children }: { kind?: Kind; title: string; lines?: string[]; children?: ReactNode }) {
  return (
    <div
      className={clsx(
        "pixel-box grid shrink-0 grid-cols-[54px_minmax(0,1fr)] items-start gap-3 px-3.5 py-3 motion-safe:animate-fade-in",
        kind ? `${kinds[kind].fill} text-on-fill` : "bg-panel text-ink"
      )}
    >
      <Mon name={kind ? kinds[kind].mon : "tikk"} className="h-[54px] w-[54px]" />
      <div className="min-w-0">
        <p className="break-words text-[18px] font-bold leading-tight">{title}</p>
        {lines.map((line, i) => (
          <p key={i} className="mt-0.5 break-words text-body-md">
            {line}
          </p>
        ))}
        {children && <div className="mt-2.5 flex flex-wrap gap-3 p-[3px]">{children}</div>}
      </div>
    </div>
  );
}

export interface ReplyActions {
  busy: boolean;
  /** False for a task that is gone, or that hasn't loaded. */
  canOpen: (taskId: string) => boolean;
  onOpen: (taskId: string) => void;
  onUndo: (turn: Turn, outcome: Outcome) => void;
  onYes: (turn: Turn, plan: SavePlan | ChangePlan) => void;
  onNo: (turn: Turn, plan: ChangePlan) => void;
}

interface ReplyCardProps extends ReplyActions {
  turn: Turn;
  /** Undo is only offered for the last thing, because later ones may build on it. */
  latest: boolean;
  now: Date;
}

export function ReplyCard({ turn, latest, now, busy, canOpen, onOpen, onUndo, onYes, onNo }: ReplyCardProps) {
  const reply: Reply = turn.reply;
  switch (reply.kind) {
    case "thinking":
      return <Card title="One moment" />;

    case "answer": {
      const { open } = reply.plan;
      return (
        <Card title={reply.plan.title} lines={reply.plan.lines}>
          {open && canOpen(open.id) && <Chip onClick={() => onOpen(open.id)}>Open</Chip>}
        </Card>
      );
    }

    case "done": {
      const { outcome, undone } = reply;
      if (undone) return <Card title={outcome.title} lines={["Undone"]} />;
      const { undo, any } = outcome;
      const canUndo = latest && undo;
      const task = outcome.task && canOpen(outcome.task.id) ? outcome.task : null;
      return (
        <Card kind={any ? outcome.who : undefined} title={outcome.title} lines={outcome.lines}>
          {(canUndo || task) && (
            <>
              {canUndo && <Chip onClick={() => onUndo(turn, outcome)}>Undo</Chip>}
              {task && <Chip onClick={() => onOpen(task.id)}>Open</Chip>}
            </>
          )}
        </Card>
      );
    }

    case "ask": {
      const { title, lines, yes, no, danger } = askText(reply.plan, now);
      if (reply.settled) return <Card title={title} lines={[reply.settled]} />;
      return (
        <Card title={title} lines={lines}>
          <Chip disabled={busy} onClick={() => onNo(turn, reply.plan)}>
            {no}
          </Chip>
          <Chip danger={danger} disabled={busy} onClick={() => onYes(turn, reply.plan)}>
            {yes}
          </Chip>
        </Card>
      );
    }

    case "pick":
      return (
        <Card title={reply.plan.title} lines={reply.plan.lines}>
          {reply.plan.options.length > 0 &&
            reply.plan.options.map((option) => (
              <Chip key={option.label} disabled={busy} onClick={() => onYes(turn, option.plan)} className="max-w-full text-left">
                <span className="min-w-0 break-words">{option.label}</span>
              </Chip>
            ))}
        </Card>
      );
  }
}
