"use client";

import { useRef, useState, type Dispatch, type SetStateAction } from "react";
import { AiUnavailable, requestAssist } from "@/lib/ai/client";
import { hush, readAloud } from "@/lib/smart/aloud";
import { askText, mustAsk } from "@/lib/smart/describe";
import { keepWords, runChange, runSave, type Outcome } from "@/lib/smart/run";
import type { AnswerPlan, ChangePlan, Option, SavePlan, SmartPlan, UnclearPlan } from "@/lib/smart/types";
import { planAs, splitPlan, understand } from "@/lib/smart/understand";
import { useSmartRows } from "./useSmartRows";

export type Reply =
  | { kind: "thinking" }
  | { kind: "done"; outcome: Outcome; undone?: boolean }
  | { kind: "answer"; plan: AnswerPlan }
  /** Waits for a yes. `settled` is what became of it when the answer was no. */
  | { kind: "ask"; plan: ChangePlan; settled?: string }
  | { kind: "pick"; plan: UnclearPlan };

/** One thing the user said and what came of it. */
export interface Turn {
  id: number;
  said: string;
  reply: Reply;
}

export type SetTurns = Dispatch<SetStateAction<Turn[]>>;
export type SaidBy = "typed" | "voice";

const KEPT_TURNS = 30;
const BACK = "Your words are back in the box.";
let nextId = 1;

interface SmartOptions {
  userId: string;
  setTurns: SetTurns;
  /** Something couldn't be saved anywhere, so the words go back in the box. */
  onLost: (words: string) => void;
}

/** Understands, asks where it has to, and carries out what is said in the box. */
export function useSmart({ userId, setTurns, onLost }: SmartOptions) {
  const rows = useSmartRows(userId);
  const live = useRef(rows);
  live.current = rows;
  const working = useRef(false);
  const [busy, setBusy] = useState(false);

  const answer = (id: number, reply: Reply) =>
    setTurns((list) => list.map((turn) => (turn.id === id ? { ...turn, reply } : turn)));

  /** One thing at a time: a double tap must not save or change twice. */
  async function once(work: () => Promise<boolean>): Promise<boolean> {
    if (working.current) return false;
    working.current = true;
    setBusy(true);
    try {
      return await work();
    } finally {
      working.current = false;
      setBusy(false);
    }
  }

  function start(said: string): number {
    hush();
    const id = nextId++;
    setTurns((list) => list.slice(1 - KEPT_TURNS).concat({ id, said, reply: { kind: "thinking" } }));
    return id;
  }

  async function carryOut(id: number, said: string, plan: SavePlan | ChangePlan, notes: string[] = []) {
    const outcome = await (plan.kind === "save" ? runSave(userId, plan, live.current) : runChange(userId, plan, live.current));
    if (outcome.any) outcome.lines.push(...notes);
    else {
      outcome.lines.push(BACK);
      onLost(said);
    }
    answer(id, { kind: "done", outcome });
    return outcome.any;
  }

  /** The AI can't help, so keep the words where they won't get lost. */
  async function keep(id: number, said: string, by: SaidBy, why: string) {
    const kept = await keepWords(userId, said, by);
    answer(id, {
      kind: "done",
      outcome: {
        ok: kept.ok,
        any: kept.ok,
        title: kept.ok ? "Kept in your Inbox" : "That wasn't saved",
        lines: [why, kept.ok ? kept.note : BACK].filter((line): line is string => Boolean(line)),
        who: "note",
        undo: kept.undo,
      },
    });
    if (!kept.ok) onLost(said);
    return kept.ok;
  }

  /** True when something was saved or changed. */
  async function follow(id: number, said: string, by: SaidBy, plan: SmartPlan, fromAi = false): Promise<boolean> {
    if (plan.kind === "save") return carryOut(id, said, plan);
    if (plan.kind === "change") {
      if (!mustAsk(plan)) return carryOut(id, said, plan);
      readAloud(askText(plan, live.current.now).title);
      answer(id, { kind: "ask", plan });
      return false;
    }
    if (plan.kind === "answer") {
      readAloud([plan.title, ...plan.lines].join(". "));
      answer(id, { kind: "answer", plan });
      return false;
    }
    if (!plan.askAi || fromAi) {
      readAloud(plan.title);
      const options: Option[] = plan.options.length || plan.question ? plan.options : saveAs(said);
      answer(id, { kind: "pick", plan: { ...plan, options } });
      return false;
    }
    let next: SmartPlan;
    try {
      next = await requestAssist(said);
    } catch (e) {
      const why = e instanceof AiUnavailable ? e.message : "The AI couldn't answer just now.";
      const split = splitPlan(said, live.current);
      return split ? carryOut(id, said, split, [`${why} I split this up myself, so have a look.`]) : keep(id, said, by, why);
    }
    return follow(id, said, by, next.kind === "unclear" ? { ...next, question: plan.question } : next, true);
  }

  const saveAs = (said: string): Option[] =>
    (["task", "note"] as const).map((type) => ({ label: `Save as a ${type}`, plan: planAs(type, said, live.current) as SavePlan }));

  return {
    rows,
    busy,
    /** What the box would do with this text. Null for an empty one. */
    read: (text: string) => understand(text, rows),
    /** Does it, and says if anything was saved or changed. Pass a plan when the user already chose what it is. */
    send: (text: string, by: SaidBy = "typed", chosen?: SmartPlan) =>
      once(async () => {
        const said = text.trim();
        const plan = chosen ?? understand(said, live.current);
        return plan ? follow(start(said), said, by, plan) : false;
      }),
    /** Yes to a change that asked, or a tap on one of the choices. */
    accept: (turn: Turn, plan: SavePlan | ChangePlan) =>
      once(async () => {
        answer(turn.id, { kind: "thinking" });
        return carryOut(turn.id, turn.said, plan);
      }),
    refuse: (turn: Turn, plan: ChangePlan) => answer(turn.id, { kind: "ask", plan, settled: "Left as it was." }),
    undo: (turn: Turn, outcome: Outcome) => {
      outcome.undo?.();
      answer(turn.id, { kind: "done", outcome, undone: true });
    },
    /** Something that happened without going through the box, such as a recording kept for later. */
    tell: (said: string, outcome: Outcome) => answer(start(said), { kind: "done", outcome }),
  };
}
