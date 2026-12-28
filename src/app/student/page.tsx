import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Clock, Flame, ListChecks, Target, Trophy } from "lucide-react";
import { ProgressRing } from "@/components/dashboard/progress-ring";
import { StatCard } from "@/components/dashboard/stat-card";
import { SubjectCard } from "@/components/dashboard/subject-card";
import {
  AchievementGrid,
  MockResultList,
  Panel,
  PracticeList,
  RecommendationList,
  TaskList,
  WeeklyActivityChart,
} from "@/components/dashboard/widgets";
import { NotConnected } from "@/components/dashboard/not-connected";
import { TaskDoneButton } from "@/components/planner/task-done-button";
import { requireRole } from "@/lib/auth/session";
import { accuracyTrend, achievements, overallProgress, subjectProgress, taskHref } from "@/lib/progress";
import { getStudentOverview } from "@/services/analytics/dashboard";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "My learning" };

const practiseHref = (topicId: string) => `/student/practice/topic/${topicId}`;

export default async function StudentHome() {
  const user = await requireRole("student");
  const o = await getStudentOverview(user.id);

  if (!o) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl font-extrabold">Hello, {user.displayName}!</h1>
        <NotConnected what="Your progress dashboard" />
      </div>
    );
  }

  const goal = o.settings.dailyTarget;
  const remaining = Math.max(0, goal - o.doneToday);
  const progress = overallProgress(o);
  const trend = accuracyTrend(o);

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="bg-brand-gradient relative overflow-hidden rounded-3xl p-6 text-white shadow-glow sm:p-8 lg:col-span-2">
          <div aria-hidden className="absolute -top-16 -right-10 size-56 rounded-full bg-white/10" />
          <div aria-hidden className="absolute right-24 -bottom-20 size-40 rounded-full bg-brand-teal/30 blur-2xl" />
          <div className="relative">
            <h1 className="text-3xl font-extrabold sm:text-4xl">Hello, {user.displayName}!</h1>
            <p className="mt-1 text-white/85">
              {remaining === 0
                ? "You've hit today's target. Brilliant!"
                : `You're ${remaining} ${remaining === 1 ? "activity" : "activities"} away from today's target.`}
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <div className="flex items-center gap-3 rounded-2xl bg-white/15 px-4 py-3 backdrop-blur">
                <Flame className="size-6 text-amber-300" aria-hidden />
                <div>
                  <p className="text-xs text-white/75">Learning streak</p>
                  <p className="font-bold">
                    {o.streakDays} {o.streakDays === 1 ? "day" : "days"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-2xl bg-white/15 px-4 py-3 backdrop-blur">
                <Target className="size-6 text-teal-200" aria-hidden />
                <div>
                  <p className="text-xs text-white/75">Today&apos;s target</p>
                  <p className="font-bold">
                    {Math.min(o.doneToday, goal)} / {goal} activities
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <Panel title="Achievements" description="Badges you earn as you learn">
          <AchievementGrid achievements={achievements(o)} />
        </Panel>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Topics mastered"
          value={`${progress}%`}
          visual={<ProgressRing value={progress} size={56} stroke={7} label="Topics mastered" />}
        />
        <StatCard label="Questions this week" value={o.totals.questionsThisWeek} icon={ListChecks} iconClassName="bg-brand-teal/10 text-[#0f766e]" />
        <StatCard
          label="Accuracy"
          value={o.totals.accuracy == null ? "—" : `${o.totals.accuracy}%`}
          icon={Trophy}
          iconClassName="bg-brand-amber/15 text-[#b45309]"
          trend={trend ?? undefined}
        />
        <StatCard label="Time learning" value={o.totals.minutesThisWeek} suffix="mins this week" icon={Clock} iconClassName="bg-brand-purple/10 text-brand-purple" />
      </div>

      <section aria-labelledby="subjects-heading">
        <h2 id="subjects-heading" className="mb-4 text-lg font-semibold">My subjects</h2>
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {o.subjects.map((s) => (
            <SubjectCard
              key={s.id}
              name={s.name}
              theme={s.themeKey}
              progress={subjectProgress(s)}
              topicsCompleted={s.topicsMastered}
              topicsTotal={s.topicsTotal}
              nextActivity={s.nextTopic?.name}
              href={s.nextTopic ? practiseHref(s.nextTopic.topicId) : "/student/subjects"}
            />
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel
          title="My study tasks"
          description="Set by your parent"
          className="lg:col-span-2"
          action={<CalendarDays className="size-5 text-muted-foreground" aria-hidden />}
        >
          <TaskList
            tasks={o.tasks}
            today={o.today}
            hrefFor={taskHref}
            action={(t) => <TaskDoneButton taskId={t.id} done={!!t.completedAt} title={t.title} />}
            empty="No tasks right now. Pick something from “Practise next”."
          />
        </Panel>
        <Panel title="Practise next" description="Picked from your scores">
          <RecommendationList items={o.recommendations} hrefFor={practiseHref} />
        </Panel>
      </div>

      <Panel title="This week" description="Minutes learning and questions answered">
        <WeeklyActivityChart activity={o.activity} />
      </Panel>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel
          title="Recent practice"
          action={<Link href="/student/practice" className="text-sm font-medium text-primary hover:underline">See all</Link>}
        >
          <PracticeList items={o.practice} hrefFor={(id) => `/student/practice/${id}/results`} />
        </Panel>
        <Panel
          title="Mock exams"
          action={<Link href="/student/mocks" className="text-sm font-medium text-primary hover:underline">See all</Link>}
        >
          <MockResultList results={o.mocks} hrefFor={(id) => `/student/mocks/attempt/${id}/results`} />
        </Panel>
      </div>
    </div>
  );
}
