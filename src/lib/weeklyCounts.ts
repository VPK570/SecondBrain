export function buildWeeklyDayCounts(tasks: { created_at: string }[]): number[] {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const t of tasks) {
    const d = new Date(t.created_at);
    const day = d.getDay();
    const index = day === 0 ? 6 : day - 1;
    counts[index]++;
  }
  return counts;
}
