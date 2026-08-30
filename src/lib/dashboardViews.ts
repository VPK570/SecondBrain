import type { Task } from "./queries";
import { buildWeeklyDayCounts } from "./weeklyCounts";

export interface DashboardViews {
  overdue: Task[];
  today: Task[];
  upcoming: Task[];
  doneTodayCount: number;
  weeklyData: number[];
  overdueCount: number;
}

function localDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ponytail: derives the dashboard's 4 task buckets + weekly chart from a
// single cached tasks array. Mirrors the original server query semantics.
export function buildDashboardViews(tasks: Task[], now = new Date()): DashboardViews {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const todayStartISO = today.toISOString();
  const todayStr = localDateStr(now);
  const weekLater = new Date(today);
  weekLater.setDate(weekLater.getDate() + 7);
  const weekLaterISO = weekLater.toISOString();

  const dayOfWeek = now.getDay();
  const monday = new Date(now);
  monday.setDate(now.getDate() - (dayOfWeek === 0 ? 6 : dayOfWeek - 1));
  monday.setHours(0, 0, 0, 0);
  const mondayISO = monday.toISOString();

  const overdue: Task[] = [];
  const todayTasks: Task[] = [];
  const upcoming: Task[] = [];
  let doneTodayCount = 0;

  for (const t of tasks) {
    if (t.status === "done") {
      if (t.updated_at && t.updated_at >= todayStartISO) doneTodayCount++;
      continue;
    }
    if (!t.due_date) {
      todayTasks.push(t);
      continue;
    }
    if (t.due_date < todayStartISO) {
      overdue.push(t);
    } else if (t.due_date.startsWith(todayStr)) {
      todayTasks.push(t);
    } else if (t.due_date <= weekLaterISO) {
      upcoming.push(t);
    }
  }

  const completedThisWeek = tasks.filter(
    (t) => t.status === "done" && t.created_at && t.created_at >= mondayISO
  );

  return {
    overdue,
    today: todayTasks,
    upcoming,
    doneTodayCount,
    weeklyData: buildWeeklyDayCounts(completedThisWeek),
    overdueCount: overdue.length,
  };
}
