"use client";

import { Search, Menu, Bell, Command } from "lucide-react";

interface TopBarProps {
  onSearchClick?: () => void;
}

export function TopBar({ onSearchClick }: TopBarProps) {
  return (
    <header className="flex justify-between items-center px-lg w-full h-16 shrink-0 bg-background z-10 sticky top-0 max-w-[1200px] mx-auto">
      {/* Mobile Menu */}
      <div className="md:hidden flex items-center gap-md">
        <button className="text-muted-foreground hover:text-foreground transition-colors">
          <Menu className="w-5 h-5" />
        </button>
        <span className="font-headline-md text-headline-md text-foreground font-semibold tracking-tight">
          Second Brain
        </span>
      </div>

      {/* Desktop Search Bar */}
      <div className="hidden md:flex flex-1 max-w-md mx-md relative group rounded-lg border border-outline-variant bg-surface-container-low overflow-hidden focus-within:border-primary transition-colors">
        <div className="absolute inset-y-0 left-0 flex items-center pl-sm pointer-events-none text-muted-foreground">
          <Search className="w-4 h-4" />
        </div>
        <input
          onClick={onSearchClick}
          className="w-full bg-transparent border-none text-foreground font-body-md py-sm pl-xl pr-12 focus:ring-0 placeholder:text-muted-foreground/50 outline-none cursor-pointer"
          placeholder="Search or Type Command..."
          type="text"
          readOnly
        />
        <div className="absolute inset-y-0 right-0 flex items-center pr-sm pointer-events-none">
          <span className="font-mono text-mono text-[#888888] flex items-center gap-1">
            <Command className="w-3 h-3" />K
          </span>
        </div>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-md ml-auto">
        <div className="flex items-center gap-sm">
          <button className="w-8 h-8 flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-surface-container-high transition-colors relative">
            <Bell className="w-5 h-5" />
            <span className="absolute top-1 right-1 w-2 h-2 bg-primary-container rounded-full" />
          </button>
          <button
            onClick={onSearchClick}
            className="md:hidden w-8 h-8 flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground hover:bg-surface-container-high transition-colors"
          >
            <Search className="w-5 h-5" />
          </button>
          <button className="ml-xs w-8 h-8 rounded-full bg-surface-container-high overflow-hidden border border-outline-variant hover:border-outline transition-colors cursor-pointer flex items-center justify-center">
            <span className="text-xs font-medium text-muted-foreground">U</span>
          </button>
        </div>
      </div>
    </header>
  );
}
