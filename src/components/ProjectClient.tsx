"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ButtonLink, Chip, Empty, LoadState, Page, PageTop, Pill, Section, Segmented } from "@/components/retro";
import { ProjectNotes } from "@/components/ProjectNotes";
import { TaskDetailSheet } from "@/components/shared/TaskDetailSheet";
import { Board } from "@/components/tasks/Board";
import { Progress } from "@/components/tasks/Progress";
import { DeleteProjectSheet, EditProjectSheet } from "@/components/tasks/ProjectSheets";
import { QuickAdd } from "@/components/tasks/QuickAdd";
import { useTaskRowActions } from "@/components/tasks/useTaskRowActions";
import { statusLabel, statusOf } from "@/lib/projectActions";
import { useProjects, useTasks, type Project } from "@/lib/queries";
import { useUser } from "@/lib/session";
import { isDone } from "@/lib/taskList";

const nothing = () => {};

/** One project, chosen by ?id= in the address. */
export function ProjectClient() {
  const { id: userId } = useUser();
  const id = useSearchParams().get("id");
  const list = useProjects(userId);
  const project = list.projects.find((p) => p.id === id);

  // A project made a moment ago isn't in the saved list yet, so look once more
  // before saying it doesn't exist.
  const [lookedFor, setLookedFor] = useState<string | null>(null);
  const looking = !project && list.status === "ready" && lookedFor !== id;
  const { mutate } = list;
  useEffect(() => {
    // Found or not, that was the one extra look.
    if (looking) void mutate().then(() => setLookedFor(id), () => setLookedFor(id));
  }, [looking, mutate, id]);

  if (project) return <ProjectView key={project.id} project={project} projects={list.projects} userId={userId} />;
  return (
    <Page>
      <PageTop title="Project" back="/projects" />
      <LoadState of={[looking ? { ...list, status: "loading" } : list]}>
        <Section>
          <Empty action={<ButtonLink href="/projects">See your projects</ButtonLink>}>
            This project isn&apos;t here. It may have been deleted.
          </Empty>
        </Section>
      </LoadState>
    </Page>
  );
}

function ProjectView({ project, projects, userId }: { project: Project; projects: Project[]; userId: string }) {
  const router = useRouter();
  // All tasks, not only this project's: then a task that moves to another one can stay open.
  const taskList = useTasks(userId);
  const tasks = useMemo(() => taskList.tasks.filter((task) => task.project_id === project.id), [taskList.tasks, project.id]);
  const [tab, setTab] = useState<"tasks" | "notes">("tasks");
  const [openId, setOpenId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const actions = useTaskRowActions(userId, setOpenId, nothing);

  const ready = taskList.status === "ready";
  const done = tasks.filter(isDone).length;
  const progress = `${done} of ${tasks.length} done`;

  return (
    <Page wide>
      <PageTop title={project.title} back="/projects" />
      <div className="k-task px-5">
        {ready && tasks.length > 0 && (
          <div className="flex items-center gap-3">
            <Progress done={done} total={tasks.length} label={progress} className="max-w-[420px] flex-1" />
            <span className="font-pixel text-pixel text-task-ink">{progress}</span>
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-3 p-[3px]">
          <Chip icon="edit" onClick={() => setEditing(true)}>
            Edit
          </Chip>
          <Chip icon="trash" danger onClick={() => setDeleting(true)}>
            Delete
          </Chip>
          {statusOf(project) !== "active" && <Pill>{statusLabel(project)}</Pill>}
        </div>
        <Segmented
          label="Part of the project"
          className="mt-3 max-w-[420px]"
          value={tab}
          options={[
            { value: "tasks", label: "Tasks" },
            { value: "notes", label: "Notes" },
          ]}
          onChange={setTab}
        />
      </div>

      {tab === "tasks" ? (
        <>
          <QuickAdd userId={userId} projects={projects} projectId={project.id} />
          <LoadState of={[taskList]}>
            <div className="px-[18px]">
              {tasks.length ? (
                <Board userId={userId} tasks={tasks} actions={actions} />
              ) : (
                <Empty>No tasks in this project yet. Type the first one above.</Empty>
              )}
            </div>
          </LoadState>
        </>
      ) : (
        <Section>
          <ProjectNotes userId={userId} project={project} />
        </Section>
      )}

      <TaskDetailSheet task={taskList.tasks.find((task) => task.id === openId) ?? null} onClose={() => setOpenId(null)} />
      <EditProjectSheet userId={userId} project={editing ? project : null} onClose={() => setEditing(false)} />
      <DeleteProjectSheet
        userId={userId}
        project={deleting ? project : null}
        tasks={ready ? tasks : null}
        onClose={() => setDeleting(false)}
        onDeleted={() => router.push("/projects")}
      />
    </Page>
  );
}
