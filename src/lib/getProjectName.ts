interface Project {
  id: string;
  title: string;
}

interface TaskWithProject {
  projects?: Project[] | Project | null;
}

export function getProjectName(
  task: TaskWithProject,
  fallback: string | null = "No project"
): string | null {
  if (!task.projects) return fallback;
  if (Array.isArray(task.projects)) return task.projects[0]?.title ?? fallback;
  return task.projects.title;
}
