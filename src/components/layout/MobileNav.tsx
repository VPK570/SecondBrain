"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Inbox, Calendar, CircleCheck, BarChart3, Settings } from "lucide-react";

const navItems = [
  { href: "/", label: "Inbox", icon: Inbox },
  { href: "/today", label: "Today", icon: Calendar },
  { href: "/review", label: "Review", icon: CircleCheck },
  { href: "/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function MobileNav() {
  const pathname = usePathname();

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-surface-container-low border-t border-outline-variant">
      <div className="flex items-center justify-around h-16 px-sm">
        {navItems.map((item) => {
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-1 px-3 py-2 rounded-lg transition-colors ${
                isActive
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <item.icon className="w-5 h-5" />
              <span className="text-[10px] font-medium">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
