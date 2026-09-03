import type { LucideIcon } from "lucide-react";
import {
  Inbox,
  Calendar,
  CircleCheck,
  BarChart3,
  Settings,
  Folder,
  CheckSquare,
  BookOpen,
  Repeat,
} from "lucide-react";

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const navItems: NavItem[] = [
  { href: "/", label: "Inbox", icon: Inbox },
  { href: "/today", label: "Today", icon: Calendar },
  { href: "/tasks", label: "All Tasks", icon: CheckSquare },
  { href: "/projects", label: "Projects", icon: Folder },
  { href: "/habits", label: "Habits", icon: Repeat },
  { href: "/study", label: "Study", icon: BookOpen },
  { href: "/review", label: "Review", icon: CircleCheck },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
];

export const footerItems: NavItem[] = [
  { href: "/settings", label: "Settings", icon: Settings },
];

export const mobileNavItems: NavItem[] = [
  { href: "/", label: "Inbox", icon: Inbox },
  { href: "/today", label: "Today", icon: Calendar },
  { href: "/tasks", label: "Tasks", icon: CheckSquare },
  { href: "/projects", label: "Projects", icon: Folder },
  { href: "/habits", label: "Habits", icon: Repeat },
  { href: "/study", label: "Study", icon: BookOpen },
  { href: "/settings", label: "Settings", icon: Settings },
];
