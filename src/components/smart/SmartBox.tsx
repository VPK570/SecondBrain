"use client";

import { useDeferredValue, useEffect, useMemo, useRef, useState, type Dispatch, type RefObject, type SetStateAction } from "react";
import clsx from "clsx";
import { Chip, kinds, Mon } from "@/components/retro";
import { TaskDetailSheet } from "@/components/shared/TaskDetailSheet";
import { AUTO_ACCEPT_CONFIDENCE, type AiItem } from "@/lib/ai/schema";
import { openAppInfo } from "@/lib/native";
import { aloudOn, canReadAloud, hush, setAloud } from "@/lib/smart/aloud";
import { planKind, planText } from "@/lib/smart/describe";
import { openTasks } from "@/lib/smart/things";
import type { SmartPlan } from "@/lib/smart/types";
import { planAs } from "@/lib/smart/understand";
import { ReplyCard } from "./ReplyCard";
import { SayBar } from "./SayBar";
import { useSmart, type SetTurns, type Turn } from "./useSmart";
import { useVoice, type VoiceTrouble } from "./useVoice";

const GUESS_ID = "smart-guess";
const QUESTIONS = ["what should I do now?", "am I free tomorrow?"];
const SAVES = ["call mom tomorrow 5pm", "note: the wifi password is"];

const isNote = (plan: SmartPlan) => plan.kind === "save" && (plan.things[0].type === "note" || plan.things[0].type === "idea");

export interface SmartBoxProps {
  userId: string;
  draft: string;
  setDraft: Dispatch<SetStateAction<string>>;
  turns: Turn[];
  setTurns: SetTurns;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onClose: () => void;
}

/** One box for saving, changing and asking, by typing or talking. */
export function SmartBox({ userId, draft, setDraft, turns, setTurns, inputRef, onClose }: SmartBoxProps) {
  // Never over something that was typed in the meantime.
  const putBack = (words: string) => setDraft((now) => (now.trim() ? now : words));
  const smart = useSmart({ userId, setTurns, onLost: putBack });
  const { rows, busy } = smart;

  const [chosen, setChosen] = useState<"task" | "note" | null>(null);
  const [trouble, setTrouble] = useState<VoiceTrouble | null>(null);
  const [check, setCheck] = useState(false);
  const [aloud, setAloudState] = useState(aloudOn);
  const [openId, setOpenId] = useState<string | null>(null);
  const chatRef = useRef<HTMLDivElement>(null);

  const text = useDeferredValue(draft);
  const { read } = smart;
  const plan = useMemo(
    () => (!text.trim() ? null : chosen ? planAs(chosen, text, rows) : read(text)),
    // `read` changes on every render, but only depends on the rows.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [text, chosen, rows]
  );

  useEffect(() => hush, []);
  useEffect(() => {
    const chat = chatRef.current;
    if (chat) chat.scrollTop = chat.scrollHeight;
  }, [turns]);

  function write(words: string) {
    setDraft(words);
    setTrouble(null);
    setCheck(false);
    if (!words.trim()) setChosen(null);
  }

  function send(close = false) {
    if (busy || !draft.trim()) return;
    const words = draft;
    // The line under the box may still be about the text before the last key.
    const now = chosen ? planAs(chosen, words, rows) : undefined;
    write("");
    const sent = smart.send(words, "typed", now);
    // Long enough to see what was saved. A question or a problem keeps the box open.
    if (close) void sent.then((saved) => saved && setTimeout(onClose, 600));
    inputRef.current?.focus();
  }

  function onHeard(words: string, items?: AiItem[]) {
    const heard = read(words);
    const sure = !items || (items.length > 0 && items.every((item) => item.confidence >= AUTO_ACCEPT_CONFIDENCE));
    // Something is half typed, or it wasn't heard clearly: put the words in the box to look at first.
    if (draft.trim() || !heard || (heard.kind === "save" && !sure) || (heard.kind === "unclear" && !heard.askAi && !heard.options.length)) {
      setDraft((before) => [before.trim(), words].filter(Boolean).join(" "));
      setCheck(true);
      inputRef.current?.focus();
      return;
    }
    // The AI has already split up what was said, so don't ask it again.
    const split = items?.length && (heard.kind === "save" || (heard.kind === "unclear" && !heard.question && sure));
    void smart.send(words, "voice", split ? { kind: "save", things: items } : heard);
  }

  const voice = useVoice({
    userId,
    onHeard,
    onTrouble: setTrouble,
    onKept: () =>
      smart.tell("Voice note", {
        ok: true,
        any: true,
        title: "Recording kept",
        lines: ["You're offline. I'll write it down when you're back online."],
        who: "note",
      }),
  });

  // From the live list, so what is changed in the sheet shows there, and a deleted one closes it.
  const taskOf = (id: string | null) => rows.tasks.find((task) => task.id === id) ?? null;

  // A real name makes a better example than an invented one.
  const movable = openTasks(rows).filter(({ title }) => title.length <= 24)[0];
  const examples = SAVES.concat(movable ? `move ${movable.title} to Friday` : []);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        ref={chatRef}
        role="log"
        aria-label="Conversation"
        className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto overscroll-contain px-[3px] py-2 [&>:first-child]:mt-auto"
      >
        {turns.length === 0 && (
          <div className="grid shrink-0 justify-items-start gap-2">
            <Mon name="tikk" className="h-24 w-24 motion-safe:animate-bob" />
            <p className="font-title text-[30px] leading-[1.08]">Tell me anything</p>
            <div className="mt-1.5 flex flex-wrap gap-3 p-[3px]">
              {QUESTIONS.map((words) => (
                <Chip key={words} disabled={busy} onClick={() => void smart.send(words)}>
                  {words}
                </Chip>
              ))}
              {/* These would save or change something, so they only fill the box. */}
              {examples.map((words) => (
                <Chip
                  key={words}
                  onClick={() => {
                    write(`${words}${/ is$/.test(words) ? " " : ""}`);
                    inputRef.current?.focus();
                  }}
                >
                  {words}
                </Chip>
              ))}
            </div>
          </div>
        )}
        {turns.map((turn, i) => (
          <div key={turn.id} className="flex shrink-0 flex-col gap-3.5">
            <p className="pixel-box max-w-[84%] self-end whitespace-pre-wrap break-words bg-panel px-3.5 py-2 font-semibold">{turn.said}</p>
            <ReplyCard
              turn={turn}
              latest={i === turns.length - 1}
              now={rows.now}
              busy={busy}
              canOpen={(id) => taskOf(id) !== null}
              onOpen={setOpenId}
              onUndo={smart.undo}
              onYes={smart.accept}
              onNo={smart.refuse}
            />
          </div>
        ))}
      </div>

      <div className="flex min-h-[58px] shrink-0 items-center justify-between gap-3 px-[3px] py-1.5">
        {trouble ? (
          <p role="alert" className="min-w-0 break-words text-body-md">
            {trouble.message}
          </p>
        ) : (
          <p id={GUESS_ID} className={clsx("flex min-w-0 items-center gap-2 font-pixel text-pixel-lg", plan ? kinds[planKind(plan)].text : "text-dim")}>
            <span aria-hidden="true" className={clsx("h-3.5 w-3.5 shrink-0", plan ? kinds[planKind(plan)].fill : "bg-line")} />
            <span className="min-w-0 break-words">
              {check && "Is this right? "}
              {plan ? planText(plan, rows) : "It sorts as you type"}
            </span>
          </p>
        )}
        {trouble?.settings ? (
          <Chip className="shrink-0" onClick={() => void openAppInfo()}>
            Open settings
          </Chip>
        ) : plan ? (
          plan.kind !== "answer" &&
          !(plan.kind === "unclear" && plan.question) && (
            <Chip className="shrink-0" onClick={() => setChosen(isNote(plan) ? "task" : "note")}>
              {isNote(plan) ? "Task instead" : "Note instead"}
            </Chip>
          )
        ) : (
          canReadAloud() && (
            <Chip
              className="shrink-0"
              pressed={aloud}
              onClick={() => {
                setAloud(!aloud);
                setAloudState(!aloud);
              }}
            >
              Read aloud
            </Chip>
          )
        )}
      </div>

      <SayBar value={draft} onChange={write} onSend={send} busy={busy} inputRef={inputRef} describedBy={GUESS_ID} voice={voice} />
      <TaskDetailSheet task={taskOf(openId)} onClose={() => setOpenId(null)} />
    </div>
  );
}
