import Link from "next/link";
import { ArrowRight, BookOpenCheck, CalendarClock, Flame, Lock, Sparkles, Star, Trophy, TrendingDown, type LucideIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { ActivityChart } from "@/components/charts/activity-chart";
import { ProgressRing } from "./progress-ring";
import { SampleDataBadge } from "./sample-data-badge";
import { subjectTheme } from "@/lib/subject-theme";
import { cn } from "@/lib/utils";
import { dueLabel, isOverdue, subjectProgress, weekdayShort } from "@/lib/progress";
import {
  ACTIVITY_LABEL,
  type Achievement,
  type ActivityDay,
  type MockSummaryRow,
  type PracticeSummary,
  type Recommendation,
  type StudyTask,
  type SubjectProgress,
  type WeakTopic,
} from "@/types/dashboard";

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
    <section className={cn("min-w-0 rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:p-6", className)}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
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

export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="rounded-xl bg-muted/60 px-4 py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

const pct = (score: number, max: number) => (max ? Math.round((100 * score) / max) : 0);
const scoreTone = (p: number) => (p >= 70 ? "text-success" : p >= 55 ? "text-warning" : "text-destructive");
const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" });

export function WeakTopicsList({ topics, practiseHref }: { topics: WeakTopic[]; practiseHref?: (topicId: string) => string }) {
  if (topics.length === 0) {
    return <Empty>No weak topics right now. Topics show here once enough questions are answered.</Empty>;
  }
  return (
    <ul className="space-y-4">
      {topics.map((t) => {
        const theme = subjectTheme(t.themeKey);
        return (
          <li key={t.topicId}>
            <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
              <span className="min-w-0">
                {practiseHref ? (
                  <Link href={practiseHref(t.topicId)} className="font-medium hover:underline">{t.topic}</Link>
                ) : (
                  <span className="font-medium">{t.topic}</span>
                )}
                <span className={cn("ml-2 text-xs", theme.text)}>{t.subjectName}</span>
              </span>
              <span className="shrink-0 font-semibold text-warning">{t.accuracy}%</span>
            </div>
            <Progress value={t.accuracy} indicatorClassName="bg-warning" aria-label={`${t.topic} accuracy`} />
            <p className="mt-1 text-xs text-muted-foreground">{t.answered} questions answered</p>
          </li>
        );
      })}
    </ul>
  );
}

const REASON: Record<Recommendation["reason"], { label: string; icon: LucideIcon; cls: string }> = {
  weak: { label: "Needs practice", icon: TrendingDown, cls: "bg-warning/15 text-[#92400e]" },
  stale: { label: "Time to revisit", icon: CalendarClock, cls: "bg-brand-blue/10 text-brand-blue" },
  new: { label: "New topic", icon: Sparkles, cls: "bg-brand-teal/10 text-[#0f766e]" },
};

export function RecommendationList({
  items,
  hrefFor,
  action,
}: {
  items: Recommendation[];
  hrefFor?: (topicId: string) => string;
  /** Optional extra control per item (e.g. "Add to plan"). */
  action?: (r: Recommendation) => React.ReactNode;
}) {
  if (items.length === 0) return <Empty>Nothing to suggest yet. Questions appear as topics are published.</Empty>;
  return (
    <ul className="divide-y">
      {items.map((r) => {
        const reason = REASON[r.reason];
        const Icon = reason.icon;
        const theme = subjectTheme(r.themeKey);
        const body = (
          <>
            <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", theme.softBg, theme.text)}>
              <theme.icon className="size-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{r.topic}</span>
              <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                {r.subjectName}
                <span className={cn("inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-medium", reason.cls)}>
                  <Icon className="size-3" aria-hidden /> {reason.label}
                  {r.accuracy != null && ` · ${r.accuracy}%`}
                </span>
              </span>
            </span>
          </>
        );
        return (
          <li key={`${r.reason}-${r.topicId}`} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
            {hrefFor ? (
              <Link href={hrefFor(r.topicId)} className="group flex min-w-0 flex-1 items-center gap-3">
                {body}
                <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
              </Link>
            ) : (
              <div className="flex min-w-0 flex-1 items-center gap-3">{body}</div>
            )}
            {action?.(r)}
          </li>
        );
      })}
    </ul>
  );
}

export function SubjectBreakdown({ subjects }: { subjects: SubjectProgress[] }) {
  if (subjects.length === 0) return <Empty>No subjects yet.</Empty>;
  return (
    <ul className="space-y-4">
      {subjects.map((s) => {
        const theme = subjectTheme(s.themeKey);
        const Icon = theme.icon;
        return (
          <li key={s.id} className="flex items-center gap-3">
            <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", theme.softBg, theme.text)}>
              <Icon className="size-4" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <div className="mb-1 flex justify-between gap-2 text-sm">
                <span className="truncate font-medium">{s.name}</span>
                <span className="shrink-0 text-muted-foreground">
                  {s.accuracy == null ? "Not started" : <><span className="font-semibold text-foreground">{s.accuracy}%</span> accuracy</>}
                </span>
              </div>
              <Progress value={subjectProgress(s)} indicatorClassName={theme.bar} aria-label={`${s.name} topics mastered`} />
              <p className="mt-1 text-xs text-muted-foreground">
                {s.topicsMastered} of {s.topicsTotal} topics mastered · {s.topicsStarted} started
              </p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function TaskList({
  tasks,
  today,
  hrefFor,
  action,
  empty = "No study tasks yet.",
}: {
  tasks: StudyTask[];
  today: string;
  hrefFor?: (t: StudyTask) => string | null;
  action?: (t: StudyTask) => React.ReactNode;
  empty?: string;
}) {
  if (tasks.length === 0) return <Empty>{empty}</Empty>;
  return (
    <ul className="divide-y">
      {tasks.map((t) => {
        const theme = subjectTheme(t.themeKey ?? "default");
        const href = hrefFor?.(t) ?? null;
        const done = !!t.completedAt;
        const overdue = isOverdue(t, today);
        const due = dueLabel(t.dueDate, today);
        const title = (
          <span className={cn("block truncate font-medium", done && "text-muted-foreground line-through")}>{t.title}</span>
        );
        return (
          <li key={t.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0">
            <ProgressRing value={t.progress} size={44} stroke={5} color={done ? "var(--success)" : theme.color} label={`${t.title} progress`}>
              <span className="text-[0.65rem]">{t.progress}%</span>
            </ProgressRing>
            <div className="min-w-0 flex-1 basis-40">
              {href && !done ? <Link href={href} className="hover:underline">{title}</Link> : title}
              <p className="truncate text-xs text-muted-foreground">
                {ACTIVITY_LABEL[t.activity]}
                {t.subjectName && ` · ${t.subjectName}`}
                {t.topic && t.activity !== "practice" && ` · ${t.topic}`}
                {t.targetQuestions && ` · ${t.targetQuestions} questions`}
              </p>
              {t.notes && <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground italic">{t.notes}</p>}
            </div>
            <div className="flex items-center gap-2">
              {done ? (
                <Badge variant="success">Done</Badge>
              ) : (
                <Badge variant={overdue ? "destructive" : due === "Today" ? "warning" : "outline"}>
                  {overdue ? `Overdue · ${due}` : `Due ${due}`}
                </Badge>
              )}
              {action?.(t)}
            </div>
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
    <ul className="grid grid-cols-3 gap-3">
      {achievements.map((a) => {
        const { icon: Icon, cls } = ACHIEVEMENT_STYLE[a.kind];
        return (
          <li key={a.id} className="flex flex-col items-center gap-1.5 text-center" title={a.earned ? undefined : a.hint}>
            <span className={cn("relative grid size-12 place-items-center rounded-2xl", a.earned ? cls : "bg-muted text-muted-foreground/60")}>
              <Icon className="size-6" aria-hidden />
              {!a.earned && <Lock className="absolute -right-1 -bottom-1 size-4 rounded-full bg-white p-0.5 text-muted-foreground" aria-hidden />}
            </span>
            <span className={cn("text-xs leading-tight font-medium", !a.earned && "text-muted-foreground")}>{a.label}</span>
            <span className="sr-only">{a.earned ? "Earned" : `Not yet: ${a.hint}`}</span>
          </li>
        );
      })}
    </ul>
  );
}

export function WeeklyActivityChart({ activity }: { activity: ActivityDay[] }) {
  const data = activity.map((d) => ({ day: weekdayShort(d.date), minutes: d.minutes, questions: d.questions }));
  return (
    <ActivityChart
      data={data}
      xKey="day"
      height={240}
      series={[
        { key: "minutes", label: "Minutes", color: "#2563EB" },
        { key: "questions", label: "Questions", color: "#14B8A6" },
      ]}
    />
  );
}

export function MockScoreChart({ results }: { results: MockSummaryRow[] }) {
  if (results.length === 0) return <Empty>No mock exams sat yet.</Empty>;
  const data = [...results].reverse().map((m, i) => ({ mock: `#${i + 1}`, score: pct(m.score, m.maxScore) }));
  return (
    <ActivityChart data={data} xKey="mock" height={220} unit="%" series={[{ key: "score", label: "Score", color: "#8B5CF6" }]} />
  );
}

export function MockResultList({ results, hrefFor, limit = 5 }: { results: MockSummaryRow[]; hrefFor?: (id: string) => string; limit?: number }) {
  if (results.length === 0) return <Empty>No mock exams sat yet.</Empty>;
  return (
    <ul className="divide-y text-sm">
      {results.slice(0, limit).map((m) => {
        const p = pct(m.score, m.maxScore);
        const label = (
          <>
            <p className="truncate font-medium">{m.title}</p>
            <p className="text-xs text-muted-foreground">{shortDate(m.submittedAt)} · {m.correct}/{m.questions} correct</p>
          </>
        );
        return (
          <li key={m.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
            {hrefFor ? <Link href={hrefFor(m.id)} className="min-w-0 hover:underline">{label}</Link> : <div className="min-w-0">{label}</div>}
            <div className="shrink-0 text-right">
              <p className="font-semibold tabular-nums">{m.score}/{m.maxScore}</p>
              <p className={cn("text-xs", scoreTone(p))}>{p}%</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export function PracticeList({ items, hrefFor, limit = 5 }: { items: PracticeSummary[]; hrefFor?: (id: string) => string; limit?: number }) {
  if (items.length === 0) return <Empty>No practice sessions finished yet.</Empty>;
  return (
    <ul className="divide-y text-sm">
      {items.slice(0, limit).map((a) => {
        const p = pct(a.correct, a.questions);
        const theme = subjectTheme(a.themeKey);
        const label = (
          <>
            <p className="truncate font-medium">{a.topic}</p>
            <p className="text-xs text-muted-foreground">
              <span className={theme.text}>{a.subjectName}</span> · {shortDate(a.completedAt)}
            </p>
          </>
        );
        return (
          <li key={a.id} className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
            {hrefFor ? <Link href={hrefFor(a.id)} className="min-w-0 hover:underline">{label}</Link> : <div className="min-w-0">{label}</div>}
            <div className="shrink-0 text-right">
              <p className="font-semibold tabular-nums">{a.correct}/{a.questions}</p>
              <p className={cn("text-xs", scoreTone(p))}>{p}%</p>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
