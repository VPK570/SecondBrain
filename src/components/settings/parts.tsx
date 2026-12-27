"use client";

import type { ReactNode } from "react";
import clsx from "clsx";
import { Chip, Icon } from "@/components/retro";

interface SettingRowProps {
  title: string;
  sub?: ReactNode;
  /** The control at the right. */
  children?: ReactNode;
}

/** One setting: what it is, a line about it, and its control. */
export function SettingRow({ title, sub, children }: SettingRowProps) {
  return (
    <div className="flex min-h-[64px] items-center justify-between gap-4 border-b-3 border-line py-2.5">
      <div className="min-w-0 flex-1">
        <p className="break-words text-row">{title}</p>
        {sub && <p className="mt-0.5 break-words text-sub text-dim">{sub}</p>}
      </div>
      {children && <div className="flex shrink-0 items-center gap-3 p-[3px]">{children}</div>}
    </div>
  );
}

interface OnOffProps {
  /** What it switches, for screen readers. */
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
}

export function OnOff({ label, on, onChange, disabled }: OnOffProps) {
  const state = on ? "On" : "Off";
  return (
    <Chip pressed={on} aria-label={`${state}, ${label}`} disabled={disabled} className="min-w-[62px] justify-center" onClick={() => onChange(!on)}>
      {state}
    </Chip>
  );
}

interface CheckRowProps {
  label: string;
  sub?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** One line in a list where several can be chosen. */
export function CheckRow({ label, sub, checked, onChange }: CheckRowProps) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="k-event flex min-h-[52px] w-full items-center gap-4 py-1.5 pl-[3px] text-left"
    >
      <span className={clsx("pixel-box tick grid h-[22px] w-[22px] shrink-0 place-items-center", checked ? "tick-on text-on-fill" : "text-transparent")}>
        <Icon name="check" size={18} weight={4} />
      </span>
      <span className="min-w-0">
        <span className="block break-words text-row">{label}</span>
        {sub && <span className="block text-sub text-dim">{sub}</span>}
      </span>
    </button>
  );
}

/** The choices of a number, with the saved one added if it isn't one of them. */
export function numberOptions(usual: number[], saved: number, text: (value: number) => string) {
  const values = usual.indexOf(saved) >= 0 ? usual : usual.concat(saved).sort((a, b) => a - b);
  return values.map((value) => (
    <option key={value} value={value}>
      {text(value)}
    </option>
  ));
}

/** "At the time", "10 minutes before", "1 hour before". */
export function leadText(minutes: number) {
  if (minutes === 0) return "At the time";
  if (minutes % 60 === 0) return minutes === 60 ? "1 hour before" : `${minutes / 60} hours before`;
  return `${minutes} minutes before`;
}
