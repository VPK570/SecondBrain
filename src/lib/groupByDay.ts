import { parseLocalDate } from "@/lib/parseLocalDate";

interface HasDueDate {
  due_date: string | null;
}

function getDayLabel(date: Date): string {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diff = Math.round((target.getTime() - today.getTime()) / 86400000);

  if (diff === 1) return "Tomorrow";
  if (diff <= 7) {
    return date.toLocaleDateString("en-US", { weekday: "long" });
  }
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function groupByDay<T extends HasDueDate>(tasks: T[]): { label: string; tasks: T[] }[] {
  const groups = new Map<string, T[]>();

  for (const task of tasks) {
    if (!task.due_date) continue;
    const dateStr = task.due_date.split("T")[0];
    const date = parseLocalDate(dateStr);
    const label = getDayLabel(date);

    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(task);
  }

  return Array.from(groups.entries()).map(([label, tasks]) => ({ label, tasks }));
}
