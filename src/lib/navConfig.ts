import type { LucideIcon } from "lucide-react";
import {
  Inbox,
  Sun,
  Layers,
  BarChart3,
  Settings,
  CheckSquare,
  BookOpen,
  Repeat,
  CircleCheck,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export function isNavItemActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

export const navItems: NavItem[] = [
  { href: "/", label: "Inbox", icon: Inbox },
  { href: "/today", label: "Today", icon: Sun },
  { href: "/projects", label: "Plans", icon: Layers },
  { href: "/tasks", label: "All Tasks", icon: CheckSquare },
  { href: "/habits", label: "Habits", icon: Repeat },
  { href: "/study", label: "Study", icon: BookOpen },
  { href: "/review", label: "Review", icon: CircleCheck },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
];

export const footerItems: NavItem[] = [
  { href: "/settings", label: "Settings", icon: Settings },
];

export const mobileNavItems: NavItem[] = [
  { href: "/today", label: "Today", icon: Sun },
  { href: "/", label: "Inbox", icon: Inbox },
  { href: "/projects", label: "Plans", icon: Layers },
];

export const mobileMoreItems: NavItem[] = [
  { href: "/habits", label: "Habits", icon: Repeat },
  { href: "/study", label: "Study", icon: BookOpen },
  { href: "/review", label: "Review", icon: CircleCheck },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/tasks", label: "All Tasks", icon: CheckSquare },
  { href: "/settings", label: "Settings", icon: Settings },
];
