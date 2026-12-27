"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon } from "@/components/retro/Icon";
import { activeTab, tabItems, type NavItem } from "@/lib/navConfig";
import { usePendingCaptures } from "@/lib/offline/usePendingCaptures";
import { useCapture } from "./shell-context";

function Tab({ item, pathname }: { item: NavItem; pathname: string }) {
  const active = activeTab(pathname) === item.href;
  return (
    <Link
      href={item.href}
      prefetch
      // "page" is this exact page. "true" is a page listed under More.
      aria-current={active ? (item.href === "/more" && pathname !== "/more" ? "true" : "page") : undefined}
      className={`grid h-16 content-center justify-items-center gap-[3px] font-pixel text-[17px] leading-[1.1] outline-offset-[-3px] ${
        active ? "text-task-ink" : "text-dim"
      }`}
    >
      <Icon name={item.icon} />
      {item.label}
    </Link>
  );
}

/** The bar at the bottom of the phone screen. */
export function MobileNav() {
  const pathname = usePathname() ?? "";
  const capture = useCapture();
  const waiting = usePendingCaptures();
  const [today, calendar, notes, more] = tabItems;

  return (
    <nav aria-label="Main" className="shrink-0 border-t-3 border-line bg-bg pb-safe md:hidden">
      <div className="grid h-[75px] grid-cols-5 items-center">
        <Tab item={today} pathname={pathname} />
        <Tab item={calendar} pathname={pathname} />
        <button
          type="button"
          onClick={() => capture.open()}
          aria-label={waiting ? `Add. ${waiting} waiting to sync` : "Add"}
          aria-haspopup="dialog"
          className="group relative h-[62px] w-[62px] justify-self-center"
        >
          <span className="grid h-full w-full place-items-center bg-task text-on-fill transition-transform duration-100 [clip-path:polygon(50%_0,100%_25%,100%_75%,50%_100%,0_75%,0_25%)] group-active:scale-90">
            <Icon name="plus" size={28} weight={3.4} />
          </span>
          {waiting > 0 && (
            <span
              aria-hidden="true"
              className="absolute -right-1 -top-1 min-w-[22px] bg-ink px-1.5 text-center font-pixel text-pixel-sm text-bg"
            >
              {waiting}
            </span>
          )}
        </button>
        <Tab item={notes} pathname={pathname} />
        <Tab item={more} pathname={pathname} />
      </div>
    </nav>
  );
}
