import type { IconName } from "@/components/retro/Icon";

export interface NavItem {
  href: string;
  label: string;
  icon: IconName;
  /** A few words about the page, for the More screen. */
  hint?: string;
  /** Other addresses that belong to this page. */
  also?: string[];
}

/** The four pages in the bottom bar. The + sits in the middle. */
export const tabItems: NavItem[] = [
  { href: "/today", label: "Today", icon: "sun", also: ["/"] },
  { href: "/calendar", label: "Calendar", icon: "calendar" },
  { href: "/notes", label: "Notes", icon: "note" },
  { href: "/more", label: "More", icon: "more" },
];

/** Everything else: listed on the More screen and in the desktop sidebar. */
export const moreItems: NavItem[] = [
  { href: "/tasks", label: "Tasks", icon: "list", hint: "All of them, by date or project" },
  { href: "/projects", label: "Projects", icon: "folder", hint: "Tasks grouped by project", also: ["/project"] },
  { href: "/habits", label: "Habits", icon: "loop", hint: "Watch each habit grow" },
  { href: "/study", label: "Study", icon: "book", hint: "Subjects, sessions, deadlines" },
  { href: "/done", label: "Done", icon: "check", hint: "What you finished, and your crew" },
  { href: "/week", label: "Week", icon: "calendar", hint: "What got done, what slipped, what is next" },
  { href: "/inbox", label: "Inbox", icon: "inbox", hint: "Things you saved to sort later" },
  { href: "/review", label: "Review", icon: "help", hint: "Items the app was not sure about" },
  { href: "/settings", label: "Settings", icon: "cog", hint: "Calendar, reminders, export" },
];

/** True on the page itself and anything below it. */
export function isNavItemActive(pathname: string, item: NavItem): boolean {
  return [item.href].concat(item.also ?? []).some((href) =>
    href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`)
  );
}

/** The tab to light up. Pages that are only listed under More light up More. */
export function activeTab(pathname: string): string | null {
  const tab = tabItems.find((item) => isNavItemActive(pathname, item));
  if (tab) return tab.href;
  return moreItems.some((item) => isNavItemActive(pathname, item)) ? "/more" : null;
}
