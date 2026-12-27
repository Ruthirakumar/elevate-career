import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "cn";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { subjectTheme } from "@/lib/subject-theme";

type SubjectCardProps = {
  name: string;
  /** Theme key: maths | english | verbal | nonverbal (others fall back to neutral). */
  theme: string;
  progress: number;
  topicsCompleted: number;
  topicsTotal: number;
  nextActivity?: string;
  href?: string;
  className?: string;
};

export function SubjectCard({
  name,
  theme,
  progress,
  topicsCompleted,
  topicsTotal,
  nextActivity,
  href,
  className,
}: SubjectCardProps) {
  const t = subjectTheme(theme);
  const Icon = t.icon;
  const body = (
    <Card
      className={cn(
        "h-full gap-4 px-5 transition-all duration-200",
        href && "group-hover/link:-translate-y-0.5 group-hover/link:shadow-card-hover",
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <span className={cn("grid size-11 place-items-center rounded-xl", t.softBg, t.text)}>
          <Icon className="size-5" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-base leading-tight font-semibold">{name}</h3>
          <p className="text-xs text-muted-foreground">
            {topicsCompleted} of {topicsTotal} topics · {topicsTotal - topicsCompleted} remaining
          </p>
        </div>
        <span className={cn("text-lg font-bold tabular-nums", t.text)}>{Math.round(progress)}%</span>
      </div>
      <Progress value={progress} indicatorClassName={t.bar} aria-label={`${name} progress`} />
      {nextActivity && (
        <p className="flex items-center justify-between gap-2 text-sm">
          <span className="truncate text-muted-foreground">
            Next: <span className="font-medium text-foreground">{nextActivity}</span>
          </span>
          {href && (
            <ArrowRight className={cn("size-4 shrink-0 transition-transform group-hover/link:translate-x-0.5", t.text)} />
          )}
        </p>
      )}
    </Card>
  );
  return href ? (
    <Link href={href} className="group/link block rounded-2xl focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
      {body}
    </Link>
  ) : (
    body
  );
}
