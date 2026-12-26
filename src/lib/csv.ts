interface Task {
  title: string;
  status: string;
  priority: string | null;
  due_date: string | null;
  scheduled_for: string | null;
  project_id: string | null;
  created_at: string;
  completed_at: string | null;
}

function cell(value: string | null): string {
  const text = value ?? "";
  const safe = /^\s*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replace(/"/g, '""') + '"';
}

export function tasksCsv(tasks: Task[], projects: { id: string; title: string }[]): string {
  const names = new Map(projects.map(({ id, title }) => [id, title]));
  const lines = ["Title,Status,Priority,Due date,Scheduled day,Project,Created,Completed"];
  for (const task of tasks) {
    lines.push([
      task.title, task.status, task.priority, task.due_date, task.scheduled_for,
      names.get(task.project_id ?? "") ?? null, task.created_at, task.completed_at,
    ].map(cell).join(","));
  }
  return lines.join("\r\n") + "\r\n";
}
