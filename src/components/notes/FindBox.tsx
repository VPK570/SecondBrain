import { forwardRef, type InputHTMLAttributes } from "react";
import clsx from "clsx";
import { Icon } from "@/components/retro";

export interface FindBoxProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Read out by screen readers. */
  label: string;
  /** Shows a cross that empties the box. */
  onClear: () => void;
}

/** The search box, on the Notes page and in Search. */
export const FindBox = forwardRef<HTMLInputElement, FindBoxProps>(function FindBox(
  { label, onClear, className, ...rest },
  ref
) {
  return (
    <div className={clsx("pixel-box flex h-[50px] items-center bg-panel pl-3.5 focus-within:pixel-task", className)}>
      <Icon name="search" />
      <input
        ref={ref}
        type="text"
        aria-label={label}
        enterKeyHint="search"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        // The box itself turns yellow instead.
        className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-[17px] text-ink outline-none placeholder:text-dim"
        {...rest}
      />
      {rest.value ? (
        <button type="button" aria-label="Clear" onClick={onClear} className="grid h-11 w-11 shrink-0 place-items-center">
          <Icon name="x" size={18} />
        </button>
      ) : null}
    </div>
  );
});
