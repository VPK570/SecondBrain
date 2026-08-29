export function buildWeeklyDayCounts(tasks: { created_at?: string | null }[]): number[] {
  const counts = [0, 0, 0, 0, 0, 0, 0];
  for (const t of tasks) {
    if (!t.created_at) continue;
    const d = new Date(t.created_at);
    const day = d.getDay();
    const index = day === 0 ? 6 : day - 1;
    counts[index]++;
  }
  return counts;
}
