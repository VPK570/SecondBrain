import type { MonName } from "./Mon";

export type Kind = "task" | "event" | "habit" | "note";

interface KindLook {
  /** Put this on a wrapper. bg-kind and text-kind-ink inside it then use this colour. */
  className: string;
  /** Solid fill. Text on it is text-on-fill. */
  fill: string;
  /** Text in this colour, readable on both themes. */
  text: string;
  mon: MonName;
  monName: string;
  label: string;
}

export const kinds: Record<Kind, KindLook> = {
  task: { className: "k-task", fill: "bg-task", text: "text-task-ink", mon: "tikk", monName: "Tikk", label: "Task" },
  event: { className: "k-event", fill: "bg-event", text: "text-event-ink", mon: "tock", monName: "Tock", label: "Event" },
  habit: { className: "k-habit", fill: "bg-habit", text: "text-habit-ink", mon: "potto1", monName: "Potto", label: "Habit" },
  note: { className: "k-note", fill: "bg-note", text: "text-note-ink", mon: "scribb", monName: "Scribb", label: "Note" },
};
