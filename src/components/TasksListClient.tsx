"use client";

import { useMemo, useState } from "react";
import { Button, ButtonLink, Chip, Empty, LoadState, Page, PageTop, Section, Segmented } from "@/components/retro";
import { TaskDetailSheet } from "@/components/shared/TaskDetailSheet";
import { PickBar } from "@/components/tasks/PickBar";
import { QuickAdd } from "@/components/tasks/QuickAdd";
import { TaskRow } from "@/components/tasks/TaskRow";
import { useRowLimit } from "@/components/tasks/useRowLimit";
import { useTaskRowActions } from "@/components/tasks/useTaskRowActions";
import { useProjects, useTasks } from "@/lib/queries";
import { useUser } from "@/lib/session";
import { firstRows, groupTasks, type GroupBy, type Priority, type Show, type TaskFilter } from "@/lib/taskList";

const ALL_OPEN: TaskFilter = { show: "open", priority: null };
const SHOW: { value: Show; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "doing", label: "Doing" },
  { value: "done", label: "Finished" },
  { value: "all", label: "All" },
];
const PRIORITIES: { value: Priority; label: string }[] = [
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

/** Every task, by date or by project. */
export function TasksListClient() {
  const { id: userId } = useUser();
  const taskList = useTasks(userId);
  const { tasks } = taskList;
  const { projects } = useProjects(userId);

  const [by, setBy] = useState<GroupBy>("date");
  const [filter, setFilter] = useState<TaskFilter>(ALL_OPEN);
  const [filterOpen, setFilterOpen] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  /** The ids that are picked, or null when nobody is picking. */
  const [picked, setPicked] = useState<Record<string, true> | null>(null);
  const { limit, endRef, reset } = useRowLimit();

  const actions = useTaskRowActions(userId, setOpenId, (id) =>
    setPicked((now) => {
      const next = { ...now };
      if (next[id]) delete next[id];
      else next[id] = true;
      return next;
    })
  );

  const groups = useMemo(() => groupTasks(tasks, by, filter), [tasks, by, filter]);
  const shown = useMemo(() => groups.reduce<typeof tasks>((all, group) => all.concat(group.tasks), []), [groups]);
  const filtered = filter.show !== "open" || filter.priority !== null;

  function change(next: { by?: GroupBy; filter?: TaskFilter }) {
    if (next.by) setBy(next.by);
    if (next.filter) setFilter(next.filter);
    reset();
  }

  return (
    <Page className={picked ? "!pb-0" : undefined}>
      <PageTop title="Tasks" back="/more" />
      <QuickAdd userId={userId} projects={projects} />

      <div className="flex flex-wrap items-center gap-3 px-[18px] pt-3.5">
        <Segmented<GroupBy>
          label="Sort tasks"
          value={by}
          options={[
            { value: "date", label: "By date" },
            { value: "project", label: "By project" },
          ]}
          onChange={(value) => change({ by: value })}
        />
        <div className="flex gap-3 p-[3px]">
          <Chip pressed={filtered} aria-expanded={filterOpen} onClick={() => setFilterOpen(!filterOpen)}>
            Filter
          </Chip>
          <Chip pressed={picked !== null} onClick={() => setPicked(picked ? null : {})}>
            Pick
          </Chip>
        </div>
      </div>

      {filterOpen && (
        <div className="px-[18px] pt-3">
          <Segmented<Show>
            label="Which tasks"
            value={filter.show}
            options={SHOW}
            onChange={(show) => change({ filter: { ...filter, show } })}
          />
          <div role="group" aria-label="Priority" className="mt-3 flex flex-wrap gap-3 p-[3px]">
            {PRIORITIES.map(({ value, label }) => (
              <Chip
                key={value}
                pressed={filter.priority === value}
                onClick={() => change({ filter: { ...filter, priority: filter.priority === value ? null : value } })}
              >
                {label}
              </Chip>
            ))}
            {filtered && (
              <Chip icon="x" onClick={() => change({ filter: ALL_OPEN })}>
                Clear
              </Chip>
            )}
          </div>
        </div>
      )}

      <LoadState of={[taskList]} rows={7}>
        {groups.length === 0 ? (
          <Section>
            {filtered ? (
              <Empty action={<Button onClick={() => change({ filter: ALL_OPEN })}>Show open tasks</Button>}>
                No tasks match this filter.
              </Empty>
            ) : tasks.length ? (
              <Empty>Nothing left to do. Tikk is proud of you.</Empty>
            ) : (
              <Empty>No tasks yet. Type your first one above.</Empty>
            )}
          </Section>
        ) : (
          firstRows(groups, limit).map((group) => (
            <Section
              key={group.id}
              title={group.title}
              tone={group.late ? "late" : undefined}
              action={
                group.projectId ? (
                  <ButtonLink href={`/project?id=${group.projectId}`} icon="folder" aria-label={`Open ${group.title}`} className="mr-[3px]">
                    Open
                  </ButtonLink>
                ) : undefined
              }
            >
              {group.tasks.map((task) => (
                <TaskRow
                  key={task.id}
                  task={task}
                  by={by}
                  actions={actions}
                  selected={picked ? Boolean(picked[task.id]) : undefined}
                />
              ))}
            </Section>
          ))
        )}
        {shown.length > limit && <div key={limit} ref={endRef} aria-hidden="true" className="h-14" />}
      </LoadState>

      {picked && (
        <PickBar
          userId={userId}
          // Only what is on the list now: a filter may have hidden some.
          picked={shown.filter((task) => picked[task.id])}
          total={shown.length}
          projects={projects}
          onAll={() => {
            const all: Record<string, true> = {};
            shown.forEach((task) => (all[task.id] = true));
            setPicked(all);
          }}
          onEnd={() => setPicked(null)}
        />
      )}
      <TaskDetailSheet task={tasks.find((task) => task.id === openId) ?? null} onClose={() => setOpenId(null)} />
    </Page>
  );
}
