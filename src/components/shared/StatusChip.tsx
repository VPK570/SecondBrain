interface StatusChipProps {
  status: "active" | "completed" | "archived" | "todo" | "in_progress" | "done" | "unsure";
  size?: "sm" | "md";
}

const statusConfig = {
  active: { label: "Active", className: "bg-primary-container/10 text-primary border-primary-container/20" },
  completed: { label: "Done", className: "bg-primary-container/10 text-primary border-primary-container/20" },
  archived: { label: "Archived", className: "bg-surface-container-high text-muted-foreground border-outline-variant" },
  todo: { label: "To Do", className: "bg-surface-container-high text-muted-foreground border-outline-variant" },
  in_progress: { label: "In Progress", className: "bg-primary-container/10 text-primary border-primary-container/20" },
  done: { label: "Done", className: "bg-primary-container/10 text-primary border-primary-container/20" },
  unsure: { label: "Unsure", className: "bg-yellow-500/10 text-yellow-500 border-yellow-500/20" },
};

export function StatusChip({ status, size = "sm" }: StatusChipProps) {
  const config = statusConfig[status];

  return (
    <span
      className={`inline-flex items-center rounded border font-label-md ${
        size === "sm" ? "px-xs py-[2px] text-[10px]" : "px-sm py-xs text-label-md"
      } ${config.className}`}
    >
      {config.label}
    </span>
  );
}
