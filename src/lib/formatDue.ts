import { parseLocalDate } from "@/lib/parseLocalDate";

export function formatDue(due: string | null): { text: string; overdue: boolean } {
  if (!due) return { text: "No due date", overdue: false };
  const dateStr = due.split("T")[0];
  const d = parseLocalDate(dateStr);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diff = d.getTime() - today.getTime();
  const days = Math.round(diff / 86400000);
  if (days === 0) return { text: "Today", overdue: false };
  if (days === -1) return { text: "Yesterday", overdue: true };
  if (days === 1) return { text: "Tomorrow", overdue: false };
  if (days < 0) return { text: `${Math.abs(days)}d overdue`, overdue: true };
  if (days <= 7) return { text: `in ${days}d`, overdue: false };
  return { text: d.toLocaleDateString("en-US", { month: "short", day: "numeric" }), overdue: false };
}
