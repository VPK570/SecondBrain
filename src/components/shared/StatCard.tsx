import type { LucideIcon } from "lucide-react";

interface StatCardProps {
  icon: LucideIcon;
  value: string;
  label: string;
  badge?: string;
  showSync?: boolean;
}

export function StatCard({ icon: Icon, value, label, badge, showSync }: StatCardProps) {
  return (
    <div className="surface-1 rounded-lg p-md flex flex-col card-hover transition-all duration-200">
      <div className="flex items-center justify-between mb-sm">
        <Icon className="w-5 h-5 text-muted-foreground" />
        {badge && (
          <span className="bg-primary-container/10 text-primary px-xs py-[2px] rounded font-label-md text-[10px]">
            {badge}
          </span>
        )}
        {showSync && (
          <span className="w-2 h-2 rounded-full bg-primary-container" />
        )}
      </div>
      <span className="font-headline-lg text-headline-lg text-foreground font-semibold tracking-tight">
        {value}
      </span>
      <span className="font-body-md text-body-md text-muted-foreground mt-xs">
        {label}
      </span>
    </div>
  );
}
