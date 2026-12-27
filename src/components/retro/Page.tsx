"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import clsx from "clsx";
import { useSearch } from "@/components/layout/shell-context";
import { IconButton } from "./Button";
import { Icon } from "./Icon";

/** Keeps every screen the same width on a computer. `wide` is for calendars and boards. */
export function Page({ wide, children, className }: { wide?: boolean; children: ReactNode; className?: string }) {
  return (
    <div className={clsx("mx-auto w-full pb-7", wide ? "max-w-[1100px]" : "max-w-[760px]", className)}>{children}</div>
  );
}

/** Opens search. PageTop already has one. */
export function SearchButton({ className }: { className?: string }) {
  const search = useSearch();
  return <IconButton icon="search" label="Search" onClick={search.open} className={className} />;
}

export interface PageTopProps {
  title: string;
  /** Shows a back arrow to this address. A computer has the sidebar instead of More, so none goes there. */
  back?: string;
  /** Extra buttons, before search. */
  children?: ReactNode;
}

/** Title row at the top of every screen, with search. */
export function PageTop({ title, back, children }: PageTopProps) {
  return (
    <header className="flex items-center justify-between gap-3 px-5 pb-1.5 pt-[18px]">
      {back && (
        <Link
          href={back}
          aria-label="Back"
          className={clsx("-ml-3 grid h-11 w-11 shrink-0 place-items-center", back === "/more" && "md:hidden")}
        >
          <Icon name="left" />
        </Link>
      )}
      <h1 className="min-w-0 flex-1 break-words font-title text-page">{title}</h1>
      <div className="flex shrink-0 items-center">
        {children}
        <SearchButton />
      </div>
    </header>
  );
}

export interface SectionProps {
  title?: string;
  /** "late" makes the title red-orange, for overdue things. */
  tone?: "late";
  /** Shown at the right of the title. */
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}

/** A titled block with the standard side padding. */
export function Section({ title, tone, action, children, className }: SectionProps) {
  return (
    <section className={clsx("px-[18px] pt-[18px]", className)}>
      {title && (
        <div className="mb-1 flex items-center justify-between gap-3">
          <h2 className={clsx("min-w-0 break-words font-title text-section", tone === "late" && "text-late")}>{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
