import clsx from "clsx";

export interface ProgressProps {
  done: number;
  total: number;
  /** Such as "3 of 8 done", for screen readers. */
  label: string;
  className?: string;
}

/** A bar of blocks in the colour of the k-* class around it. */
export function Progress({ done, total, label, className }: ProgressProps) {
  const percent = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
  const blocks = "[mask-image:repeating-linear-gradient(90deg,#000_0_10px,transparent_10px_13px)]";
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className={clsx("h-3 bg-panel", blocks, className)}>
      <div className="h-full bg-kind" style={{ width: `${percent}%` }} />
    </div>
  );
}
