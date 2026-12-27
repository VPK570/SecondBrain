"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/retro/Button";
import { Icon } from "@/components/retro/Icon";
import { Mon } from "@/components/retro/Mon";
import { isNavItemActive, moreItems, tabItems, type NavItem } from "@/lib/navConfig";
import { useCapture, useSearch } from "./shell-context";
import { SyncNote } from "./SyncNote";

// More only lists the pages below, so a computer doesn't need it as a page of its own.
const main = tabItems.filter((item) => item.href !== "/more");

function SideLink({ item, active }: { item: NavItem; active: boolean }) {
  return (
    <Link
      href={item.href}
      prefetch
      aria-current={active ? "page" : undefined}
      className={`flex min-h-[44px] items-center gap-3 px-3 font-pixel text-pixel outline-offset-[-3px] ${
        active ? "bg-task text-on-fill" : "text-dim hover:bg-panel hover:text-ink"
      }`}
    >
      <Icon name={item.icon} size={22} />
      {item.label}
    </Link>
  );
}

/** The menu at the left of a computer screen. */
export function Sidebar() {
  const pathname = usePathname() ?? "";
  const capture = useCapture();
  const search = useSearch();

  return (
    <aside className="hidden h-full w-60 shrink-0 flex-col border-r-3 border-line bg-bg md:flex">
      <Link href="/today" className="flex items-center gap-3 px-4 pb-3 pt-4">
        <Mon name="tikk" size={44} />
        <span className="font-title text-[25px] leading-[1.05]">Second Brain</span>
      </Link>
      <div className="flex flex-col gap-3 px-[19px] py-2">
        <Button variant="main" icon="plus" onClick={() => capture.open()} aria-haspopup="dialog">
          Add
        </Button>
        <Button icon="search" onClick={search.open} aria-haspopup="dialog" className="!justify-start">
          Search
          <kbd className="ml-auto font-pixel text-pixel-sm text-dim">Ctrl K</kbd>
        </Button>
      </div>
      <nav aria-label="Main" className="mt-2 flex flex-1 flex-col overflow-y-auto px-4 pb-4">
        {main.map((item) => (
          <SideLink key={item.href} item={item} active={isNavItemActive(pathname, item)} />
        ))}
        <div className="my-2 border-t-3 border-line" />
        {moreItems.map((item) => (
          <SideLink key={item.href} item={item} active={isNavItemActive(pathname, item)} />
        ))}
      </nav>
      <SyncNote />
    </aside>
  );
}
