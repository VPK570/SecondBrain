"use client";

import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Icon, IconButton } from "@/components/retro";
import { newClientId } from "@/lib/offline/queue";
import type { ChecklistItem } from "@/lib/queries";

export interface StepsProps {
  steps: ChecklistItem[];
  onChange: (steps: ChecklistItem[]) => void;
  /** Save now, when a box loses focus. */
  onBlur: () => void;
}

const boxClass =
  "min-h-[44px] w-full min-w-0 resize-none bg-transparent py-2.5 text-[17px] font-medium leading-[1.4] [field-sizing:content] placeholder:text-dim focus:outline-none";

/** The checklist inside a task. */
export function Steps({ steps, onChange, onBlur }: StepsProps) {
  const [text, setText] = useState("");
  const latest = useRef({ text, steps, onChange });
  latest.current = { text, steps, onChange };

  function add() {
    const title = latest.current.text.trim();
    if (!title) return;
    latest.current.text = "";
    setText("");
    latest.current.onChange(latest.current.steps.concat({ id: newClientId(), text: title, done: false }));
  }
  const addRef = useRef(add);
  addRef.current = add;
  // A step that was typed but not added yet still counts when the sheet closes.
  useEffect(() => () => addRef.current(), []);

  const change = (id: string, patch: Partial<ChecklistItem>) =>
    onChange(steps.map((step) => (step.id === id ? { ...step, ...patch } : step)));

  return (
    <div className="k-task mx-[3px]">
      <ul>
        {steps.map((step) => (
          <li key={step.id} className="flex items-start border-b-3 border-line">
            <button
              type="button"
              role="checkbox"
              aria-checked={step.done}
              aria-label={step.text}
              onClick={() => change(step.id, { done: !step.done })}
              className="-ml-3 grid h-11 w-11 shrink-0 place-items-center"
            >
              <span
                className={clsx(
                  "pixel-box tick grid h-[18px] w-[18px] place-items-center",
                  step.done ? "tick-on text-on-fill" : "text-transparent"
                )}
              >
                <Icon name="check" size={14} weight={4} />
              </span>
            </button>
            <textarea
              rows={1}
              value={step.text}
              aria-label="Step"
              onChange={(event) => change(step.id, { text: event.target.value.replace(/\n/g, " ") })}
              onKeyDown={(event) => event.key === "Enter" && (event.preventDefault(), event.currentTarget.blur())}
              onBlur={() => {
                // Emptying a step takes it off the list.
                if (!step.text.trim()) onChange(steps.filter((other) => other.id !== step.id));
                onBlur();
              }}
              className={clsx(boxClass, step.done && "text-dim line-through")}
            />
            <IconButton
              icon="x"
              label={`Remove ${step.text}`}
              className="-mr-3 text-dim"
              onClick={() => onChange(steps.filter((other) => other.id !== step.id))}
            />
          </li>
        ))}
      </ul>
      <div className="flex items-start">
        <span aria-hidden="true" className="-ml-3 grid h-11 w-11 shrink-0 place-items-center text-dim">
          <Icon name="plus" size={20} />
        </span>
        <textarea
          rows={1}
          value={text}
          aria-label="Add a step"
          placeholder="Add a step"
          enterKeyHint="done"
          onChange={(event) => setText(event.target.value.replace(/\n/g, " "))}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            add();
          }}
          onBlur={() => {
            add();
            onBlur();
          }}
          className={boxClass}
        />
      </div>
    </div>
  );
}
