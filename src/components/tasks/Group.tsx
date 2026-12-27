import { useId, type ReactNode } from "react";
import clsx from "clsx";

/** A question with a row of choices under it, in the same style as a Field. */
export function Group({ label, hint, children, className }: { label: string; hint?: ReactNode; children: ReactNode; className?: string }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className={clsx("mt-4", className)}>
      <p id={id} className="font-pixel text-[19px] leading-[1.15] text-dim">
        {label}
      </p>
      <div className="mt-1.5 flex flex-wrap gap-3 p-[3px]">{children}</div>
      {hint && <p className="mt-2 text-sub text-dim">{hint}</p>}
    </div>
  );
}
