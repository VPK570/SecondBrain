// What the Projects page says about each project.

import { statusOf } from "@/lib/projectActions";
import type { Project, Task } from "@/lib/queries";
import { groupTasks, isDone } from "@/lib/taskList";
import { dayInText, deadlineDay } from "@/lib/taskWhen";

export interface ProjectCard {
  project: Project;
  done: number;
  total: number;
  /** The open task to do first. */
  next: Task | null;
  /** The earliest deadline of an open task, "YYYY-MM-DD". */
  due: string | null;
}

export function projectCards(projects: Project[], tasks: Task[], now = new Date()): ProjectCard[] {
  const byProject: Record<string, Task[]> = {};
  tasks.forEach((task) => {
    if (task.project_id) (byProject[task.project_id] = byProject[task.project_id] ?? []).push(task);
  });
  const order: Record<string, number> = { active: 0, paused: 1, completed: 2, archived: 3 };
  return projects
    .map((project) => {
      const own = byProject[project.id] ?? [];
      const first = groupTasks(own, "date", { show: "open", priority: null }, now)[0];
      const days = own
        .filter((task) => !isDone(task) && task.due_date)
        .map((task) => deadlineDay(task)!)
        .sort();
      return {
        project,
        done: own.filter(isDone).length,
        total: own.length,
        next: first?.tasks[0] ?? null,
        due: days[0] ?? null,
      };
    })
    .sort((a, b) => order[statusOf(a.project)] - order[statusOf(b.project)] || a.project.title.localeCompare(b.project.title));
}

/** "3 left, first deadline tomorrow". */
export function cardText({ done, total, due }: ProjectCard, now = new Date()): string {
  if (!total) return "No tasks yet";
  if (done === total) return "Everything is done";
  return due ? `${total - done} left, first deadline ${dayInText(due, now)}` : `${total - done} left`;
}
