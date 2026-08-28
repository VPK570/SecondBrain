const priorityColors: Record<string, string> = {
  high: "bg-destructive/10 text-destructive border-destructive/20",
  medium: "bg-primary-container/10 text-primary border-primary-container/20",
  low: "bg-surface-container-high text-muted-foreground border-outline-variant",
};

export function getPriorityColor(priority: string): string {
  return priorityColors[priority] ?? priorityColors.low;
}
