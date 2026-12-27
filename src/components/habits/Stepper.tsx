import clsx from "clsx";

interface StepperProps {
  /** What is counted, for screen readers. */
  name: string;
  count: number;
  max: number;
  onChange: (count: number) => void;
}

/** Minus and plus, side by side. */
export function Stepper({ name, count, max, onChange }: StepperProps) {
  const button = "grid h-11 w-11 place-items-center font-pixel text-[26px] leading-none text-ink disabled:text-dim disabled:opacity-50";
  return (
    <span className="pixel-box mx-[3px] inline-flex bg-panel">
      <button type="button" className={button} aria-label={`One less: ${name}`} disabled={count <= 0} onClick={() => onChange(count - 1)}>
        -
      </button>
      <button
        type="button"
        className={clsx(button, "border-l-3 border-line")}
        aria-label={`One more: ${name}`}
        disabled={count >= max}
        onClick={() => onChange(count + 1)}
      >
        +
      </button>
    </span>
  );
}
