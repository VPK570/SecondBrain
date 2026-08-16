import type { LucideIcon } from "lucide-react";

interface StreamItemProps {
  icon: LucideIcon;
  iconColor?: string;
  iconBg?: string;
  source: string;
  time: string;
  title: string;
  badge?: string;
}

export function StreamItem({
  icon: Icon,
  iconColor = "text-muted-foreground",
  iconBg = "bg-surface-container-high",
  source,
  time,
  title,
  badge,
}: StreamItemProps) {
  return (
    <div className="group p-sm rounded border border-transparent hover:border-outline-variant hover:bg-surface-container-low transition-all cursor-pointer flex gap-sm items-start relative">
      {/* Left accent bar on hover */}
      <div className="absolute left-0 top-sm bottom-sm w-[2px] bg-primary-container opacity-0 group-hover:opacity-100 transition-opacity rounded-r" />

      {/* Icon */}
      <div
        className={`w-8 h-8 rounded flex items-center justify-center shrink-0 border border-outline-variant mt-xs ${iconBg}`}
      >
        <Icon className={`w-4 h-4 ${iconColor}`} />
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-[2px]">
          <span className="font-label-md text-label-md text-muted-foreground uppercase tracking-wider text-[10px]">
            {source}
          </span>
          <span className="font-mono text-mono text-[#888888] text-[10px] opacity-0 group-hover:opacity-100 transition-opacity">
            {time}
          </span>
        </div>
        <p className="font-body-md text-body-md text-foreground truncate pr-sm">
          {title}
        </p>
        {badge && (
          <div className="mt-xs inline-flex px-xs py-[2px] rounded bg-primary-container/10 border border-primary-container/20">
            <span className="font-label-md text-label-md text-primary text-[10px]">
              {badge}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
