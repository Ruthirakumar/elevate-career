import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronLeft, ChevronRight, Pencil, Plus } from "lucide-react";
import { NotConnected } from "@/components/dashboard/not-connected";
import { Empty, RecommendationList } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { requireRole } from "@/lib/auth/session";
import { addDays, dayLabel, isIsoDate, londonToday, mondayOf, weekLabel } from "@/lib/dates";
import { subjectTheme } from "@/lib/subject-theme";
import { cn } from "@/lib/utils";
import { getStudentOverview } from "@/services/analytics/dashboard";
import { getMyChild } from "@/services/family";
import { listTasks, plannerOptions } from "@/services/study-planner";
import { ACTIVITY_LABEL, type StudyTask } from "@/types/dashboard";
import { CopyWeekButton, DeleteTaskButton, TaskDoneToggle } from "./task-actions";
import { TaskDialog } from "./task-dialog";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Study planner" };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function PlannerPage({ params, searchParams }: PageProps<"/parent/child/[childId]/planner">) {
  const parent = await requireRole("parent");
  const { childId } = await params;
  const child = await getMyChild(parent.id, childId);
  if (!child) notFound();

  const sp = await searchParams;
  const today = londonToday();
  const week = mondayOf(isIsoDate(sp.week) ? sp.week : today);
  const topicParam = typeof sp.topic === "string" && UUID.test(sp.topic) ? sp.topic : undefined;
  const base = `/parent/child/${child.id}`;

  const [tasks, options, overview] = await Promise.all([
    listTasks(child.id, week, addDays(week, 6)),
    plannerOptions(),
    getStudentOverview(child.id),
  ]);

  const header = (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href={base}>
          <ArrowLeft aria-hidden /> {child.displayName}&apos;s progress
        </Link>
      </Button>
      <div className="min-w-0">
        <h1 className="text-2xl font-bold sm:text-3xl">{child.displayName}&apos;s study plan</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Set daily activities for the week. {child.displayName} sees them on their home page and ticks them off.
        </p>
      </div>
    </>
  );

  if (!tasks) {
    return (
      <div className="space-y-6">
        {header}
        <NotConnected what="The study planner" />
      </div>
    );
  }

  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  const done = tasks.filter((t) => t.completedAt).length;
  const defaultDate = today >= week && today <= addDays(week, 6) ? today : week;
  const dialogBase = { childId: child.id, childName: child.displayName, options };

  return (
    <div className="space-y-6">
      {header}

      <div className="flex flex-col gap-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-slate-900/5 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
        <nav aria-label="Choose week" className="flex items-center gap-1">
          <Button asChild size="icon" variant="ghost" aria-label="Previous week">
            <Link href={`?week=${addDays(week, -7)}`}><ChevronLeft aria-hidden /></Link>
          </Button>
          <p className="min-w-0 flex-1 text-center font-semibold sm:flex-none sm:px-2" aria-live="polite">{weekLabel(week)}</p>
          <Button asChild size="icon" variant="ghost" aria-label="Next week">
            <Link href={`?week=${addDays(week, 7)}`}><ChevronRight aria-hidden /></Link>
          </Button>
          {week !== mondayOf(today) && (
            <Button asChild size="sm" variant="ghost">
              <Link href="?">This week</Link>
            </Button>
          )}
        </nav>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex min-w-40 flex-1 items-center gap-2 text-sm">
            <Progress value={tasks.length ? (100 * done) / tasks.length : 0} className="flex-1" aria-label="Tasks done this week" />
            <span className="shrink-0 text-muted-foreground tabular-nums">{done}/{tasks.length} done</span>
          </div>
          <CopyWeekButton childId={child.id} weekStart={week} />
          <TaskDialog
            {...dialogBase}
            defaultDate={defaultDate}
            defaultTopicId={topicParam}
            defaultOpen={!!topicParam}
            trigger={<Button><Plus aria-hidden /> Add task</Button>}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {days.map((d) => {
          const list = tasks.filter((t) => t.dueDate === d);
          const isToday = d === today;
          return (
            <section
              key={d}
              aria-labelledby={`day-${d}`}
              className={cn("flex min-w-0 flex-col rounded-2xl bg-white p-4 shadow-card ring-1 ring-slate-900/5", isToday && "ring-2 ring-primary/40")}
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <h2 id={`day-${d}`} className="font-semibold">
                  {dayLabel(d)} {isToday && <Badge variant="secondary" className="ml-1">Today</Badge>}
                </h2>
                <TaskDialog
                  {...dialogBase}
                  defaultDate={d}
                  trigger={
                    <Button size="icon" variant="ghost" aria-label={`Add a task for ${dayLabel(d)}`} title="Add a task">
                      <Plus aria-hidden />
                    </Button>
                  }
                />
              </div>
              {list.length === 0 ? (
                <p className="flex-1 rounded-xl border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">Nothing planned</p>
              ) : (
                <ul className="space-y-2">
                  {list.map((t) => (
                    <TaskItem key={t.id} t={t} today={today} edit={<TaskDialog {...dialogBase} task={t} defaultDate={t.dueDate} trigger={
                      <Button size="icon" variant="ghost" aria-label={`Edit "${t.title}"`} title="Edit"><Pencil aria-hidden /></Button>
                    } />} childId={child.id} />
                  ))}
                </ul>
              )}
            </section>
          );
        })}

        <section aria-labelledby="suggest-heading" className="min-w-0 rounded-2xl bg-brand-blue/5 p-4 ring-1 ring-brand-blue/15">
          <h2 id="suggest-heading" className="font-semibold">Suggestions</h2>
          <p className="mb-3 text-xs text-muted-foreground">Based on {child.displayName}&apos;s scores. Tap + to plan one.</p>
          {overview ? (
            <RecommendationList
              items={overview.recommendations}
              action={(r) => (
                <TaskDialog
                  {...dialogBase}
                  defaultDate={defaultDate}
                  defaultTopicId={r.topicId}
                  trigger={
                    <Button size="icon" variant="ghost" aria-label={`Plan practice for ${r.topic}`} title="Plan practice">
                      <Plus aria-hidden />
                    </Button>
                  }
                />
              )}
            />
          ) : (
            <Empty>Suggestions appear once progress tracking is on.</Empty>
          )}
        </section>
      </div>
    </div>
  );
}

function TaskItem({ t, today, edit, childId }: { t: StudyTask; today: string; edit: React.ReactNode; childId: string }) {
  const theme = subjectTheme(t.themeKey ?? "default");
  const done = !!t.completedAt;
  const overdue = !done && t.dueDate < today;
  return (
    <li className={cn("rounded-xl border p-3", done ? "bg-success/5" : overdue ? "border-destructive/30" : "bg-white")}>
      <div className="flex items-start gap-2">
        <span className={cn("mt-1.5 size-2.5 shrink-0 rounded-full", done ? "bg-success" : theme.bar)} aria-hidden />
        <div className="min-w-0 flex-1">
          <p className={cn("text-sm font-medium break-words", done && "text-muted-foreground line-through")}>{t.title}</p>
          <p className="text-xs text-muted-foreground">
            {ACTIVITY_LABEL[t.activity]}
            {t.subjectName && ` · ${t.subjectName}`}
            {t.targetQuestions && ` · ${t.targetQuestions} q`}
          </p>
          {t.notes && <p className="mt-1 line-clamp-2 text-xs italic text-muted-foreground">{t.notes}</p>}
        </div>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <Progress value={t.progress} className="h-1.5 flex-1" indicatorClassName={done ? "bg-success" : theme.bar} aria-label={`${t.title} progress`} />
        <span className="w-9 text-right text-xs text-muted-foreground tabular-nums">{t.progress}%</span>
      </div>
      <div className="mt-1 -mb-1 flex items-center justify-between">
        {overdue ? <Badge variant="destructive">Overdue</Badge> : done ? <Badge variant="success">Done</Badge> : <span />}
        <div className="flex">
          <TaskDoneToggle childId={childId} taskId={t.id} done={done} title={t.title} />
          {edit}
          <DeleteTaskButton childId={childId} taskId={t.id} title={t.title} />
        </div>
      </div>
    </li>
  );
}
