import { BookOpenCheck, Flame, Star, Trophy, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ActivityChart } from "@/components/charts/activity-chart";
import { ProgressRing } from "./progress-ring";
import { SampleDataBadge } from "./sample-data-badge";
import { subjectTheme } from "@/lib/subject-theme";
import { cn } from "@/lib/utils";
import type { Achievement, ActivityDay, MockResult, StudyTask, SubjectProgress, WeakTopic } from "@/types/dashboard";

/** Titled white card used across dashboards. `sample` adds the "Sample data" badge. */
export function Panel({
  title,
  description,
  sample,
  action,
  className,
  children,
}: {
  title: string;
  description?: string;
  sample?: boolean;
  action?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={cn("rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:p-6", className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold">
            {title}
            {sample && <SampleDataBadge />}
          </h2>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function WeakTopicsList({ topics }: { topics: WeakTopic[] }) {
  if (topics.length === 0) {
    return <p className="text-sm text-muted-foreground">No weak topics right now. Great work!</p>;
  }
  return (
    <ul className="space-y-4">
      {topics.map((t) => {
        const theme = subjectTheme(t.subject);
        return (
          <li key={`${t.subject}-${t.topic}`}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0">
                <span className="font-medium">{t.topic}</span>
                <span className={cn("ml-2 text-xs", theme.text)}>{t.subjectName}</span>
              </span>
              <span className="shrink-0 font-semibold text-warning">{t.accuracy}%</span>
            </div>
            <Progress value={t.accuracy} indicatorClassName="bg-warning" aria-label={`${t.topic} accuracy`} />
            <p className="mt-1 text-xs text-muted-foreground">{t.attempts} questions answered</p>
          </li>
        );
      })}
    </ul>
  );
}

export function SubjectBreakdown({ subjects }: { subjects: SubjectProgress[] }) {
  return (
    <ul className="space-y-4">
      {subjects.map((s) => {
        const theme = subjectTheme(s.key);
        const Icon = theme.icon;
        return (
          <li key={s.key} className="flex items-center gap-3">
            <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", theme.softBg, theme.text)}>
              <Icon className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex justify-between gap-2 text-sm">
                <span className="truncate font-medium">{s.name}</span>
                <span className="text-muted-foreground">
                  <span className="font-semibold text-foreground">{s.accuracy}%</span> accuracy
                </span>
              </div>
              <Progress value={s.progress} indicatorClassName={theme.bar} aria-label={`${s.name} topics mastered`} />
              <p className="mt-1 text-xs text-muted-foreground">
                {s.topicsCompleted} of {s.topicsTotal} topics mastered
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function TaskList({ tasks }: { tasks: StudyTask[] }) {
  return (
    <ul className="divide-y">
      {tasks.map((t) => {
        const theme = subjectTheme(t.subject);
        return (
          <li key={t.id} className="flex items-center gap-4 py-3 first:pt-0 last:pb-0">
            <ProgressRing value={t.progress} size={44} stroke={5} color={theme.color} label={`${t.title} progress`}>
              <span className="text-[0.65rem]">{t.progress}%</span>
            </ProgressRing>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{t.title}</p>
              <p className="text-xs text-muted-foreground">{t.subjectName}</p>
            </div>
            <Badge variant={t.due === "Today" ? "warning" : "outline"}>Due {t.due}</Badge>
          </li>
        );
      })}
    </ul>
  );
}

const ACHIEVEMENT_STYLE: Record<Achievement["kind"], { icon: LucideIcon; cls: string }> = {
  star: { icon: Star, cls: "bg-brand-amber/15 text-[#b45309]" },
  trophy: { icon: Trophy, cls: "bg-brand-purple/15 text-brand-purple" },
  book: { icon: BookOpenCheck, cls: "bg-brand-teal/15 text-[#0f766e]" },
  flame: { icon: Flame, cls: "bg-orange-100 text-orange-600" },
};

export function AchievementGrid({ achievements }: { achievements: Achievement[] }) {
  return (
    <ul className="grid grid-cols-4 gap-3">
      {achievements.map((a) => {
        const { icon: Icon, cls } = ACHIEVEMENT_STYLE[a.kind];
        return (
          <li key={a.id} className="flex flex-col items-center gap-2 text-center">
            <span className={cn("grid size-12 place-items-center rounded-2xl", cls)}>
              <Icon className="size-6" aria-hidden />
            </span>
            <span className="text-xs leading-tight font-medium">{a.label}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function WeeklyActivityChart({ activity }: { activity: ActivityDay[] }) {
  return (
    <ActivityChart
      data={activity}
      xKey="day"
      height={240}
      series={[
        { key: "minutes", label: "Minutes", color: "#2563EB" },
        { key: "questions", label: "Questions", color: "#14B8A6" },
      ]}
    />
  );
}

export function MockScoreChart({ results }: { results: MockResult[] }) {
  const data = results.map((m) => ({ mock: m.label, score: Math.round((m.score / m.outOf) * 100) }));
  return (
    <ActivityChart data={data} xKey="mock" height={220} unit="%" series={[{ key: "score", label: "Score", color: "#8B5CF6" }]} />
  );
}

export function MockResultList({ results }: { results: MockResult[] }) {
  return (
    <ul className="divide-y text-sm">
      {[...results].reverse().slice(0, 4).map((m) => {
        const pct = Math.round((m.score / m.outOf) * 100);
        return (
          <li key={m.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
            <div className="min-w-0">
              <p className="font-medium">{m.label}</p>
              <p className="truncate text-xs text-muted-foreground">{m.subjectName}</p>
            </div>
            <div className="text-right">
              <p className="font-semibold">
                {m.score}/{m.outOf}
              </p>
              <p className={cn("text-xs", pct >= 70 ? "text-success" : pct >= 55 ? "text-warning" : "text-destructive")}>
                {pct}%
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
