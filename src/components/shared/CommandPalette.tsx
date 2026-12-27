"use client";

import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { useRouter } from "next/navigation";
import clsx from "clsx";
import { useSWRConfig } from "swr";
import { useCapture } from "@/components/layout/shell-context";
import { FindBox } from "@/components/notes/FindBox";
import { Icon, kinds, Sheet } from "@/components/retro";
import { TaskDetailSheet } from "@/components/shared/TaskDetailSheet";
import { useHabits } from "@/lib/habitQueries";
import { moreItems, tabItems } from "@/lib/navConfig";
import { useNotes } from "@/lib/notes";
import { findOlderTasks } from "@/lib/olderTasks";
import { useInboxItems, useProjects, useSubjects, useTasks, type Task } from "@/lib/queries";
import { readSavedRows } from "@/lib/savedRows";
import { matchRank, rankDocs, recentDocs } from "@/lib/search";
import {
  eventDoc,
  eventsIn,
  habitDoc,
  inboxDoc,
  noteDoc,
  pageDoc,
  projectDoc,
  subjectDoc,
  taskDoc,
  type FoundDoc,
} from "@/lib/searchDocs";
import { useUser } from "@/lib/session";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

/** Search over everything, from the magnifying glass or Ctrl+K. */
export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [task, setTask] = useState<Task | null>(null);

  return (
    <>
      <Sheet open={open} onClose={onClose} title="Search" full initialFocus={inputRef}>
        <SearchPanel inputRef={inputRef} onClose={onClose} onOpenTask={setTask} />
      </Sheet>
      <FoundTask task={task} onClose={() => setTask(null)} />
    </>
  );
}

/** A task found by Search, opened on top of whatever page is showing. */
function FoundTask({ task, onClose }: { task: Task | null; onClose: () => void }) {
  const { id: userId } = useUser();
  // Without a task there is no reason to load the list on every page.
  const { tasks } = useTasks(task ? userId : undefined);
  // Very old tasks aren't in the list, so the row that was found has to do.
  const live = task && (tasks.filter((t) => t.id === task.id)[0] ?? task);
  return <TaskDetailSheet task={live} onClose={onClose} />;
}

const pages = tabItems.concat(moreItems).map(pageDoc);
const OLDER_WAIT_MS = 300;

/** Something to pick: a thing that was found, or "Add …". */
interface Option extends Pick<FoundDoc, "title" | "sub" | "icon" | "kind" | "done"> {
  key: string;
  run: () => void;
}

interface SearchPanelProps {
  inputRef: RefObject<HTMLInputElement | null>;
  onClose: () => void;
  onOpenTask: (task: Task) => void;
}

/** Only on the page while the sheet is open, so the lists aren't loaded before. */
function SearchPanel({ inputRef, onClose, onOpenTask }: SearchPanelProps) {
  const router = useRouter();
  const capture = useCapture();
  const { id: userId } = useUser();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const text = query.trim();

  const { docs, tasks, missing, isLoading } = useEverything(userId);
  const older = useOlderTasks(userId, text, tasks);

  const go = (doc: FoundDoc, from: Task[]): Option => ({
    ...doc,
    key: `${doc.type}:${doc.id}`,
    run: () => {
      onClose();
      const task = doc.type === "task" && from.filter((t) => t.id === doc.id)[0];
      if (task) onOpenTask(task);
      else if (doc.href) router.push(doc.href);
    },
  });

  const found = useMemo(() => (text ? rankDocs(docs.concat(pages), text) : recentDocs(docs)), [docs, text]);
  const groups: { title: string; options: Option[] }[] = text
    ? [
        { title: "Found", options: found.map((doc) => go(doc, tasks)) },
        { title: "Finished long ago", options: older.tasks.map((task) => go(taskDoc(task), older.tasks)) },
        {
          title: "Not there?",
          options: [
            {
              key: "add",
              title: `Add “${text}”`,
              sub: "As a task, a note or anything else",
              icon: "plus",
              run: () => {
                onClose();
                capture.open(text);
              },
            },
          ],
        },
      ]
    : [
        { title: "Recent", options: found.map((doc) => go(doc, tasks)) },
        { title: "Go to", options: pages.map((doc) => go(doc, tasks)) },
      ];

  const options = groups.reduce<Option[]>((all, group) => all.concat(group.options), []);
  // Stays on the same thing when more results arrive.
  const at = Math.max(0, options.map((option) => option.key).indexOf(picked ?? ""));
  const active = options[at];
  const optionId = (key: string) => `${listId}-${key}`;

  function pick(index: number) {
    const option = options[(index + options.length) % options.length];
    setPicked(option.key);
    document.getElementById(optionId(option.key))?.scrollIntoView({ block: "nearest" });
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "ArrowDown") pick(at + 1);
    else if (event.key === "ArrowUp") pick(at - 1);
    else if (event.key === "Enter") active.run();
    else return;
    event.preventDefault();
  }

  const count = found.length + older.tasks.length;
  const problem = [missing, older.problem].filter(Boolean).join(" ");

  return (
    <>
      {/* Stays in view above the results. */}
      <div className="sticky top-0 z-10 bg-bg px-[3px] pb-3 pt-[3px]">
        <FindBox
          ref={inputRef}
          label="Search everything"
          placeholder="Tasks, events, habits, notes"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={optionId(active.key)}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPicked(null);
          }}
          onKeyDown={onKeyDown}
          onClear={() => {
            setQuery("");
            setPicked(null);
            inputRef.current?.focus();
          }}
        />
      </div>

      <p role="status" className={clsx(text && !count && !isLoading ? "pt-1 text-[17px]" : "sr-only")}>
        {text && (isLoading ? "Loading" : count ? `${count} found` : "Nothing matches that.")}
      </p>
      {problem && <p className="pt-1 text-sub text-dim">{problem}</p>}

      <div id={listId} role="listbox" aria-label="Results">
        {groups
          .filter((group) => group.options.length > 0)
          .map((group) => (
            <div key={group.title} role="group" aria-label={group.title} className="pt-3">
              <p aria-hidden="true" className="font-title text-section">
                {group.title}
              </p>
              {group.options.map((option) => (
                <OptionRow
                  key={option.key}
                  id={optionId(option.key)}
                  option={option}
                  selected={option.key === active.key}
                  onPoint={() => setPicked(option.key)}
                />
              ))}
            </div>
          ))}
      </div>
    </>
  );
}

interface OptionRowProps {
  id: string;
  option: Option;
  selected: boolean;
  onPoint: () => void;
}

/** The keyboard stays in the search box, so this isn't a button. The box says which one is picked. */
function OptionRow({ id, option, selected, onPoint }: OptionRowProps) {
  const { title, sub, icon, kind, done, run } = option;
  return (
    <div
      id={id}
      role="option"
      aria-selected={selected}
      onClick={run}
      onMouseMove={selected ? undefined : onPoint}
      className={clsx(
        "-mx-2 grid min-h-[56px] cursor-pointer grid-cols-[44px_minmax(0,1fr)] items-center gap-1.5 px-1 py-1.5 active:bg-panel",
        selected && "bg-panel"
      )}
    >
      <span className={clsx("grid place-items-center", kind ? kinds[kind].text : "text-ink")}>
        <Icon name={icon} />
      </span>
      <span className="min-w-0">
        <span className={clsx("line-clamp-2 break-words text-row", done && "text-dim line-through decoration-2")}>
          {title}
        </span>
        <span className="block truncate text-sub text-dim">{sub}</span>
      </span>
    </div>
  );
}

/** Everything on this device, refreshed in the background. */
function useEverything(userId: string) {
  const tasks = useTasks(userId);
  const notes = useNotes(userId);
  const projects = useProjects(userId);
  const habits = useHabits(userId);
  const inbox = useInboxItems(userId);
  const subjects = useSubjects(userId);
  const answers = useLoadedCalendar(userId);

  const docs = useMemo(
    () =>
      ([] as FoundDoc[]).concat(
        tasks.rows.map(taskDoc),
        notes.rows.map(noteDoc),
        projects.rows.map(projectDoc),
        habits.rows.map(habitDoc),
        inbox.rows.filter((item) => item.state === "inbox").map(inboxDoc),
        subjects.rows.map(subjectDoc),
        eventsIn(answers).map((event) => eventDoc(event))
      ),
    [tasks.rows, notes.rows, projects.rows, habits.rows, inbox.rows, subjects.rows, answers]
  );

  const lists = { tasks, notes, projects, habits, "the inbox": inbox, subjects };
  const names = Object.keys(lists) as (keyof typeof lists)[];
  const failed = names.filter((name) => lists[name].status === "error");
  return {
    docs,
    tasks: tasks.rows,
    isLoading: names.some((name) => lists[name].status === "loading"),
    // Nothing found must not look like nothing there.
    missing: failed.length ? `Couldn't search ${failed.join(", ")}. ${lists[failed[0]].error?.message ?? ""}` : null,
  };
}

const CALENDAR_KEY = "calendarEvents:";
const SAVED = "sb-data:v1:";

/** Every stretch of calendar that was loaded, in this visit or kept from an earlier one. Asks Google nothing. */
function useLoadedCalendar(userId: string): unknown[] {
  const { cache } = useSWRConfig();
  return useMemo(() => {
    const mine = `${CALENDAR_KEY}${userId}:`;
    const answers: Record<string, unknown[] | undefined> = {};
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = (window.localStorage.key(i) ?? "").replace(SAVED, "");
        if (key.indexOf(mine) === 0) answers[key] = readSavedRows(key);
      }
    } catch {
      // Storage is blocked. What this visit loaded is still there.
    }
    Array.from(cache.keys()).forEach((key) => {
      const data: unknown = key.indexOf(mine) === 0 ? cache.get(key)?.data : undefined;
      if (Array.isArray(data)) answers[key] = data;
    });
    return Object.keys(answers).reduce<unknown[]>((all, key) => all.concat(answers[key] ?? []), []);
  }, [cache, userId]);
}

/** Finished tasks too old to be on this device. Asked for once typing pauses. */
function useOlderTasks(userId: string, text: string, known: Task[]) {
  const [answer, setAnswer] = useState<{ text: string; tasks: Task[]; failed: boolean }>({ text: "", tasks: [], failed: false });

  useEffect(() => {
    if (text.length < 2) return;
    let isWanted = true;
    const done = (tasks: Task[], failed: boolean) => isWanted && setAnswer({ text, tasks, failed });
    const timer = setTimeout(() => {
      Promise.resolve(findOlderTasks(userId, text)).then(
        ({ data, error }) => done(data ?? [], error !== null),
        () => done([], true)
      );
    }, OLDER_WAIT_MS);
    return () => {
      isWanted = false;
      clearTimeout(timer);
    };
  }, [userId, text]);

  const isCurrent = answer.text === text;
  return {
    // The database reads * as "anything", so check again that it really matches.
    tasks: isCurrent
      ? answer.tasks.filter((task) => matchRank(text, task.title) !== null && !known.some((k) => k.id === task.id))
      : [],
    problem: isCurrent && answer.failed ? "Tasks finished over a year ago couldn't be searched." : null,
  };
}
