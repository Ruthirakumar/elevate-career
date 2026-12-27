import type { LucideIcon } from "lucide-react";
import { TrendingDown, TrendingUp } from "lucide-react";
import { cn } from "cn";
import { Card } from "@/components/ui/card";

type StatCardProps = {
  label: string;
  value: React.ReactNode;
  /** Small text after the value, e.g. "this month". */
  suffix?: string;
  icon?: LucideIcon;
  /** Tailwind classes for the icon tile, e.g. "bg-brand-teal/10 text-[#0f766e]". */
  iconClassName?: string;
  /** Percentage change vs. previous period; positive = good. */
  trend?: number;
  /** Replace the icon tile with any visual (e.g. a ProgressRing). */
  visual?: React.ReactNode;
  className?: string;
};

export function StatCard({
  label,
  value,
  suffix,
  icon: Icon,
  iconClassName = "bg-accent text-primary",
  trend,
  visual,
  className,
}: StatCardProps) {
  return (
    <Card className={cn("flex-row items-center gap-4 px-5", className)}>
      {visual ??
        (Icon && (
          <span className={cn("grid size-12 shrink-0 place-items-center rounded-xl", iconClassName)}>
            <Icon className="size-6" aria-hidden />
          </span>
        ))}
      <div className="min-w-0">
        <p className="text-sm font-medium text-muted-foreground">{label}</p>
        <p className="mt-0.5 flex items-baseline gap-1.5">
          <span className="text-2xl font-bold tabular-nums text-foreground">{value}</span>
          {suffix && <span className="text-sm text-muted-foreground">{suffix}</span>}
        </p>
        {trend !== undefined && (
          <p
            className={cn(
              "mt-1 inline-flex items-center gap-1 text-xs font-medium",
              trend >= 0 ? "text-success" : "text-destructive",
            )}
          >
            {trend >= 0 ? <TrendingUp className="size-3.5" /> : <TrendingDown className="size-3.5" />}
            {trend >= 0 ? "+" : ""}
            {trend}% vs last week
          </p>
        )}
      </div>
    </Card>
  );
}
