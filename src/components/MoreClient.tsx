"use client";

import { useState } from "react";
import Link from "next/link";
import { Button, Icon, Page, PageTop, Pill, Section, Segmented, Sheet, useTheme, type Theme } from "@/components/retro";
import { habitState, indexLogs } from "@/lib/habitGrowth";
import { useHabitLogs, useHabits } from "@/lib/habitQueries";
import { moreItems } from "@/lib/navConfig";
import { useInboxItems, useProjects, useSubjects, useTasks } from "@/lib/queries";
import { signOut, useUser } from "@/lib/session";
import { isDone } from "@/lib/taskList";

/** A few words per page. A list that hasn't loaded has none, so it never claims there is nothing. */
function useCounts(userId: string): Record<string, string | null> {
  const tasks = useTasks(userId);
  const projects = useProjects(userId);
  const habits = useHabits(userId);
  const logs = useHabitLogs(userId);
  const inbox = useInboxItems(userId);
  const subjects = useSubjects(userId);

  const ready = (...lists: { status: string }[]) => lists.every((list) => list.status === "ready");
  const some = (n: number, text: string) => (n ? `${n} ${text}` : null);
  const index = indexLogs(logs.logs);
  return {
    "/tasks": ready(tasks) ? some(tasks.tasks.filter((task) => !isDone(task)).length, "open") : null,
    "/projects": ready(projects)
      ? some(projects.projects.filter((project) => (project.status ?? "active") === "active").length, "active")
      : null,
    "/habits": ready(habits, logs)
      ? some(habits.habits.filter((habit) => !habitState(habit, index).done).length, "left")
      : null,
    "/study": ready(subjects) ? some(subjects.subjects.length, subjects.subjects.length === 1 ? "subject" : "subjects") : null,
    "/inbox": ready(inbox) ? some(inbox.items.filter((item) => item.state === "inbox").length, "to sort") : null,
    "/review": ready(tasks) ? some(tasks.tasks.filter((task) => task.is_unsure && !isDone(task)).length, "to check") : null,
  };
}

/** Everything that isn't in the bottom bar. */
export function MoreClient() {
  const { id: userId, name, email } = useUser();
  const counts = useCounts(userId);
  const [theme, setTheme] = useTheme();
  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState(false);

  return (
    <Page>
      <PageTop title="More" />
      <nav aria-label="Other pages" className="px-[18px] pt-2">
        {moreItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="grid min-h-[70px] grid-cols-[52px_minmax(0,1fr)_auto_auto] items-center gap-3.5 border-b-3 border-line"
          >
            <span className="grid h-[52px] place-items-center">
              <Icon name={item.icon} />
            </span>
            <span className="min-w-0 py-2">
              <span className="block text-[18px] font-bold leading-[1.3]">{item.label}</span>
              {item.hint && <span className="block text-body-md text-dim">{item.hint}</span>}
            </span>
            {counts[item.href] ? <Pill>{counts[item.href]}</Pill> : <span />}
            <Icon name="right" size={20} className="text-dim" />
          </Link>
        ))}
      </nav>

      <Section title="Appearance">
        <Segmented<Theme>
          label="Appearance"
          className="max-w-[420px]"
          value={theme}
          options={[
            { value: "dark", label: "Dark" },
            { value: "light", label: "Light" },
            { value: "auto", label: "Auto" },
          ]}
          onChange={setTheme}
        />
        <p className="mt-2 text-sub text-dim">Auto follows your device.</p>
      </Section>

      <Section title="Account">
        <p className="break-words text-row">{name}</p>
        {email && <p className="break-words text-body-md text-dim">{email}</p>}
        <Button className="ml-[3px] mt-4" onClick={() => setAsking(true)}>
          Sign out
        </Button>
      </Section>

      <Sheet open={asking} onClose={() => setAsking(false)} title="Sign out?">
        <p className="text-[17px]">
          Everything you saved stays in your account. The copy on this device is cleared, so if you are offline, wait until
          you are back online.
        </p>
        <div className="mx-[3px] mb-[3px] mt-6 flex flex-wrap gap-3">
          <Button variant="main" className="flex-1" onClick={() => setAsking(false)}>
            Stay
          </Button>
          <Button
            busy={leaving}
            onClick={() => {
              setLeaving(true);
              void signOut();
            }}
          >
            Sign out
          </Button>
        </div>
      </Sheet>
    </Page>
  );
}
