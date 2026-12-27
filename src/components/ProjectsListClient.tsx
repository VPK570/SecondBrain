"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Empty, IconButton, LoadState, Page, PageTop, Pill, Section } from "@/components/retro";
import { Progress } from "@/components/tasks/Progress";
import { DeleteProjectSheet, EditProjectSheet, NewProjectSheet } from "@/components/tasks/ProjectSheets";
import { statusLabel, statusOf } from "@/lib/projectActions";
import { cardText, projectCards, type ProjectCard } from "@/lib/projectList";
import { useProjects, useTasks, type Project } from "@/lib/queries";
import { useUser } from "@/lib/session";

export function ProjectsListClient() {
  const { id: userId } = useUser();
  const router = useRouter();
  const projectList = useProjects(userId);
  const taskList = useTasks(userId);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState<Project | null>(null);

  const cards = useMemo(() => projectCards(projectList.projects, taskList.tasks), [projectList.projects, taskList.tasks]);

  return (
    <Page wide>
      <PageTop title="Projects" back="/more" />
      <LoadState of={[projectList, taskList]}>
        <Section className="!pt-3">
          {cards.length === 0 ? (
            <Empty
              action={
                <Button variant="main" icon="plus" onClick={() => setCreating(true)}>
                  New project
                </Button>
              }
            >
              No projects yet. Make one to keep tasks that belong together in one place.
            </Empty>
          ) : (
            <>
              <Button variant="main" icon="plus" className="mb-4 ml-[3px] mt-[3px]" onClick={() => setCreating(true)}>
                New project
              </Button>
              <ul className="grid gap-x-8 md:grid-cols-2">
                {cards.map((card) => (
                  <Card key={card.project.id} card={card} onEdit={() => setEditing(card.project)} onDelete={() => setDeleting(card.project)} />
                ))}
              </ul>
            </>
          )}
        </Section>
      </LoadState>

      <NewProjectSheet
        userId={userId}
        open={creating}
        onClose={() => setCreating(false)}
        onCreated={(project) => router.push(`/project?id=${project.id}`)}
      />
      <EditProjectSheet userId={userId} project={editing} onClose={() => setEditing(null)} />
      <DeleteProjectSheet
        userId={userId}
        project={deleting}
        tasks={deleting ? taskList.tasks.filter((task) => task.project_id === deleting.id) : null}
        onClose={() => setDeleting(null)}
      />
    </Page>
  );
}

function Card({ card, onEdit, onDelete }: { card: ProjectCard; onEdit: () => void; onDelete: () => void }) {
  const { project, done, total, next } = card;
  const active = statusOf(project) === "active";
  return (
    <li className="k-task flex items-start gap-1 border-b-3 border-line py-3.5">
      <Link href={`/project?id=${project.id}`} className="min-w-0 flex-1">
        <span className="flex items-start justify-between gap-3">
          <span className="min-w-0 break-words font-title text-card">{project.title}</span>
          {!active && <Pill>{statusLabel(project)}</Pill>}
        </span>
        <span className="mt-1 block text-body-md text-dim">{cardText(card)}</span>
        {next && <span className="mt-0.5 block break-words text-body-md">Next: {next.title}</span>}
        {total > 0 && <Progress done={done} total={total} label={`${done} of ${total} done`} className="mt-2.5" />}
      </Link>
      <span className="-mr-2 -mt-2.5 flex shrink-0 flex-col">
        <IconButton icon="edit" label={`Edit ${project.title}`} onClick={onEdit} />
        <IconButton icon="trash" label={`Delete ${project.title}`} onClick={onDelete} className="text-late" />
      </span>
    </li>
  );
}
