import type { ButtonHTMLAttributes, ReactNode } from "react";
import clsx from "clsx";
import { Icon, type IconName } from "./Icon";
import { kinds, type Kind } from "./kinds";

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Set it, true or false, when the chip is a choice. Leave it out when it just does something. */
  pressed?: boolean;
  /** Red text, for "Delete". */
  danger?: boolean;
  icon?: IconName;
}

/** A small button. Group them in a `flex flex-wrap gap-3 p-[3px]`. */
export function Chip({ pressed, danger, icon, className, type = "button", children, ...rest }: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={pressed}
      className={clsx(
        "pixel-box inline-flex min-h-[44px] items-center gap-1.5 px-[13px] font-pixel text-[19px] leading-[1.2] transition-transform duration-75 active:translate-y-[3px] disabled:opacity-50",
        pressed ? "bg-task text-on-fill" : clsx("bg-panel", danger ? "text-late" : "text-ink"),
        className
      )}
      {...rest}
    >
      {icon && <Icon name={icon} size={18} />}
      {children}
    </button>
  );
}

export interface SegmentedProps<T extends string> {
  /** Names the group for screen readers. */
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  className?: string;
}

/** Two to four choices side by side, one of them on. */
export function Segmented<T extends string>({ label, value, options, onChange, className }: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className={clsx("pixel-box m-[3px] flex bg-panel", className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={clsx(
            "min-h-[44px] flex-auto px-3.5 text-center font-pixel text-pixel",
            option.value === value ? "bg-task text-on-fill" : "text-dim"
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export interface PillProps {
  /** Filled with this colour. Grey without it. */
  kind?: Kind;
  children: ReactNode;
  className?: string;
}

/** A small label that can't be tapped: a count, a state. */
export function Pill({ kind, children, className }: PillProps) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 whitespace-nowrap px-2 py-0.5 font-pixel text-pixel-sm",
        kind ? `${kinds[kind].fill} text-on-fill` : "bg-panel text-dim",
        className
      )}
    >
      {children}
    </span>
  );
}
