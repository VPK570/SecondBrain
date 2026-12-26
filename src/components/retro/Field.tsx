"use client";

import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import clsx from "clsx";

interface FieldText {
  label: string;
  /** Extra help under the box. */
  hint?: ReactNode;
  /** What is wrong. Also marks the box as invalid. */
  error?: string | null;
  /** Classes for the wrapper around label and box. */
  className?: string;
}

export type FieldProps = FieldText &
  (
    | ({ as?: "input" } & Omit<InputHTMLAttributes<HTMLInputElement>, "className">)
    | ({ as: "select" } & Omit<SelectHTMLAttributes<HTMLSelectElement>, "className">)
    | ({ as: "textarea" } & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "className">)
  );

export type FieldElement = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

const boxClass =
  "pixel-box mx-[3px] mt-2 block min-h-[48px] w-[calc(100%-6px)] bg-panel px-3 py-2.5 font-body text-[17px] text-ink placeholder:text-dim focus:pixel-task disabled:opacity-50";

/** A labelled input, select or text area. Other props go to the box itself. */
export const Field = forwardRef<FieldElement, FieldProps>(function Field(props, ref) {
  const { as = "input", label, hint, error, className, ...rest } = props;
  const noteId = useId();
  const note = error ?? hint;
  // Which element it is depends on `as`, which TypeScript can't follow through the spread.
  const Box = as as "input";
  return (
    <div className={className}>
      <label className="block font-pixel text-[19px] leading-[1.15] text-dim">
        {label}
        <Box
          ref={ref as React.Ref<HTMLInputElement>}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? noteId : undefined}
          className={clsx(boxClass, as === "textarea" ? "min-h-[120px] resize-none font-medium" : "font-semibold")}
          {...(rest as InputHTMLAttributes<HTMLInputElement>)}
        />
      </label>
      {note && (
        <p id={noteId} className={clsx("mt-2 text-sub", error ? "text-late" : "text-dim")}>
          {note}
        </p>
      )}
    </div>
  );
});
