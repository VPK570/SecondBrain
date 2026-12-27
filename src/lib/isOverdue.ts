import { dueDay } from "@/lib/dates";
import { isAllDayValue } from "@/lib/recurrence";

/** An all-day task is overdue from the next local day, a timed one once its time has passed. */
export function isOverdue(dueDate: string | null, status: string): boolean {
  if (!dueDate || status === "done") return false;
  const now = new Date();
  if (!isAllDayValue(dueDate)) return new Date(dueDate) < now;
  return dueDay(dueDate) < new Date(now.getFullYear(), now.getMonth(), now.getDate());
}
