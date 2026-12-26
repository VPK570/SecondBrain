"use client";

import Link from "next/link";
import {
  BarChart3,
  BookOpen,
  Check,
  CheckSquare,
  ChevronRight,
  CircleCheck,
  Moon,
  Repeat,
  Settings,
  ShieldCheck,
} from "lucide-react";
import { useHabits } from "@/lib/habitQueries";
import { useInboxItems, useSubjects, useTasks } from "@/lib/queries";
import { useUser } from "@/lib/session";

export function MoreClient() {
  const { id: userId, name, email } = useUser();
  const habits = useHabits(userId);
  const subjects = useSubjects(userId);
  const tasks = useTasks(userId);
  const inbox = useInboxItems(userId);

  // null until the list has loaded, so a failed load doesn't claim there is nothing.
  const habitCount = habits.status === "ready" ? habits.rows.length : null;
  const subjectCount = subjects.status === "ready" ? subjects.rows.length : null;
  const activeTaskCount = tasks.status === "ready" ? tasks.rows.filter((t) => t.status !== "done").length : null;
  const inboxCount = inbox.status === "ready" ? inbox.rows.filter((i) => i.state === "inbox").length : null;
  const initial = name.charAt(0).toUpperCase();

  const groups = [
    {
      title: "Knowledge & Growth",
      items: [
        {
          href: "/habits",
          label: "Habits & Rhythms",
          description: habitCount === null ? "Daily tracker" : `${habitCount} active habit${habitCount === 1 ? "" : "s"}, daily tracker`,
          icon: Repeat,
          color: "text-primary",
        },
        {
          href: "/study",
          label: "Study & Flashcards",
          description: subjectCount === null ? "Your library" : `${subjectCount} subject${subjectCount === 1 ? "" : "s"} in your library`,
          icon: BookOpen,
          color: "text-tertiary",
        },
        {
          href: "/tasks",
          label: "All Tasks",
          description: activeTaskCount === null ? "Everything in one list" : `${activeTaskCount} active task${activeTaskCount === 1 ? "" : "s"}`,
          icon: CheckSquare,
          color: "text-secondary",
        },
      ],
    },
    {
      title: "Reflection & Flow",
      items: [
        {
          href: "/review",
          label: "Weekly Review",
          description: "Clarify, reflect, and reset",
          icon: CircleCheck,
          color: "text-primary",
        },
        {
          href: "/analytics",
          label: "Calm Insights & Analytics",
          description: "Gentle reflection, zero stress metrics",
          icon: BarChart3,
          color: "text-tertiary",
        },
      ],
    },
  ];

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-[720px] flex-col gap-lg px-gutter pb-lg pt-md md:px-margin-desktop">
      <section className="relative overflow-hidden rounded-xl bg-surface-container p-md shadow-md">
        <div className="pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-primary/5 blur-2xl" />
        <div className="relative flex items-center justify-between gap-sm">
          <div className="flex min-w-0 items-center gap-md">
            <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-surface-container-high font-headline-md text-headline-md font-semibold text-primary ring-2 ring-primary/20">
              {initial}
              <span className="absolute bottom-0 right-0 h-3.5 w-3.5 rounded-full bg-secondary ring-2 ring-surface-container" />
            </div>
            <div className="flex min-w-0 flex-col">
              <h1 className="truncate font-headline-sm text-headline-sm font-semibold text-on-surface">
                {name}
              </h1>
              <p className="mt-0.5 truncate font-body-sm text-body-sm text-on-surface-variant">
                {email}
              </p>
              <div className="mt-1 flex items-center gap-2">
                <span className="rounded bg-surface-container-high px-1.5 py-0.5 font-label-sm text-label-sm uppercase tracking-wide text-primary">
                  Local-first
                </span>
                {inboxCount ? (
                  <span className="font-label-sm text-label-sm text-secondary">
                    {inboxCount} to process
                  </span>
                ) : (
                  <span className="font-label-sm text-label-sm text-on-surface-variant">
                    Inbox clear
                  </span>
                )}
              </div>
            </div>
          </div>
          <Link
            href="/settings"
            aria-label="Account Settings"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-on-surface-variant transition-colors hover:text-primary"
          >
            <Settings className="h-5 w-5" />
          </Link>
        </div>
      </section>

      {groups.map((group) => (
        <section key={group.title} className="flex flex-col gap-xs">
          <h2 className="px-1 font-headline-sm text-headline-sm font-medium text-on-surface">
            {group.title}
          </h2>
          <div className="flex flex-col overflow-hidden rounded-xl bg-surface-container shadow-sm">
            {group.items.map((item, index) => (
              <div key={item.href}>
                {index > 0 && <div className="h-px w-full bg-surface-container-high/40" />}
                <Link
                  href={item.href}
                  className="group flex items-center justify-between p-md transition-colors hover:bg-surface-container-high/60 active:bg-surface-container-high"
                >
                  <div className="flex min-w-0 items-center gap-md">
                    <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-high ${item.color}`}>
                      <item.icon className="h-[22px] w-[22px]" />
                    </div>
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate font-body-md text-body-md font-medium text-on-surface">
                        {item.label}
                      </span>
                      <span className="truncate font-body-sm text-body-sm text-on-surface-variant">
                        {item.description}
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-outline transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            ))}
          </div>
        </section>
      ))}

      <section className="flex flex-col gap-xs">
        <h2 className="px-1 font-headline-sm text-headline-sm font-medium text-on-surface">
          Preferences & System
        </h2>
        <div className="flex flex-col overflow-hidden rounded-xl bg-surface-container shadow-sm">
          <div className="flex items-center justify-between p-md">
            <div className="flex min-w-0 items-center gap-md">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-secondary">
                <Moon className="h-[22px] w-[22px]" />
              </div>
              <div className="flex min-w-0 flex-col">
                <div className="flex items-center gap-1.5">
                  <span className="font-body-md text-body-md font-medium text-on-surface">Appearance</span>
                  <span className="h-2 w-2 rounded-full bg-secondary" />
                </div>
                <span className="truncate font-body-sm text-body-sm text-on-surface-variant">
                  Obsidian Grove (Botanical Dark)
                </span>
              </div>
            </div>
            <div
              aria-label="Dark theme is active"
              className="flex h-6 w-12 shrink-0 items-center rounded-full bg-primary-container p-0.5"
            >
              <div className="flex h-5 w-5 translate-x-6 items-center justify-center rounded-full bg-on-primary-container shadow-sm">
                <Check className="h-3 w-3 text-surface" />
              </div>
            </div>
          </div>
          <div className="h-px w-full bg-surface-container-high/40" />
          <Link
            href="/settings"
            className="group flex items-center justify-between p-md transition-colors hover:bg-surface-container-high/60 active:bg-surface-container-high"
          >
            <div className="flex min-w-0 items-center gap-md">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-primary">
                <ShieldCheck className="h-[22px] w-[22px]" />
              </div>
              <div className="flex min-w-0 flex-col">
                <span className="font-body-md text-body-md font-medium text-on-surface">Data & Settings</span>
                <span className="truncate font-body-sm text-body-sm text-on-surface-variant">
                  Account, integrations, and storage
                </span>
              </div>
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-outline transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </section>

      <footer className="pb-safe pt-md text-center">
        <p className="font-label-sm text-label-sm uppercase tracking-[0.2em] text-on-surface-variant/60">
          Second Brain · Obsidian Grove
        </p>
        <p className="mt-1 font-body-sm text-body-sm text-on-surface-variant/60">
          A calm place for a clear mind.
        </p>
      </footer>
    </div>
  );
}
