import type { ReactNode } from "react";

/** Buttons that stay at the bottom of a sheet. They cover its padding, or the list would show below them. */
export function SheetFoot({ children }: { children: ReactNode }) {
  return (
    <div className="sticky -bottom-[calc(22px+env(safe-area-inset-bottom,0px))] -mx-5 -mb-[calc(22px+env(safe-area-inset-bottom,0px))] mt-3 bg-bg px-[23px] pb-[calc(25px+env(safe-area-inset-bottom,0px))] pt-3">
      {children}
    </div>
  );
}
