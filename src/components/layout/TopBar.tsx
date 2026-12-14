"use client";

import Link from "next/link";
import { Search, Command } from "lucide-react";

interface TopBarProps {
  onSearchClick?: () => void;
}

export function TopBar({ onSearchClick }: TopBarProps) {
  return (
    <header className="sticky top-0 z-10 mx-auto hidden h-16 w-full max-w-[1200px] shrink-0 items-center justify-between bg-background px-lg md:flex">
      <div className="relative w-full max-w-md">
        <Search className="absolute left-sm top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          onClick={onSearchClick}
          readOnly
          aria-label="Search or run a command"
          className="w-full cursor-pointer rounded-lg border border-outline-variant bg-transparent py-sm pl-xl pr-12 font-body-md text-body-md text-foreground placeholder:text-muted-foreground/50 focus:border-primary focus:outline-none focus:ring-0"
          placeholder="Search or type a command..."
          type="text"
        />
        <div className="absolute right-sm top-1/2 flex -translate-y-1/2 items-center gap-xs rounded border border-outline-variant bg-surface-container px-xs py-[2px] font-label-sm text-label-sm text-muted-foreground">
          <Command className="h-3 w-3" />
          <span>K</span>
        </div>
      </div>

      <div className="ml-auto flex items-center gap-md">
        <Link
          href="/more"
          aria-label="Open profile"
          className="flex h-9 w-9 items-center justify-center rounded-full border border-outline-variant bg-surface-container-high transition-colors hover:border-outline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <span aria-hidden="true" className="text-xs font-medium text-muted-foreground">
            U
          </span>
        </Link>
      </div>
    </header>
  );
}
