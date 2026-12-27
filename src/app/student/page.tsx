import type { Metadata } from "next";
import { CalendarDays, Clock, Flame, ListChecks, Target, Trophy } from "lucide-react";
import { ProgressRing } from "@/components/dashboard/progress-ring";
import { SampleDataBadge } from "@/components/dashboard/sample-data-badge";
import { StatCard } from "@/components/dashboard/stat-card";
import { SubjectCard } from "@/components/dashboard/subject-card";
import {
  AchievementGrid,
  Panel,
  TaskList,
  WeakTopicsList,
  WeeklyActivityChart,
} from "@/components/dashboard/widgets";
import { requireRole } from "@/lib/auth/session";
import { getStudentDashboard } from "@/services/analytics/dashboard";

export const metadata: Metadata = { title: "My learning" };

export default async function StudentHome() {
  const user = await requireRole("student");
  const d = await getStudentDashboard(user.id);
  const remaining = Math.max(0, d.dailyTarget.goal - d.dailyTarget.done);

  return (
    <div className="space-y-6">
      {d.isSample && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <SampleDataBadge />
          Your real scores appear here once practice opens. These numbers are examples.
        </p>
      )}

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
                  <p className="font-bold">{d.streakDays} days</p>
                </div>
              </div>
              <div className="flex items-center gap-3 rounded-2xl bg-white/15 px-4 py-3 backdrop-blur">
                <Target className="size-6 text-teal-200" aria-hidden />
                <div>
                  <p className="text-xs text-white/75">Today&apos;s target</p>
                  <p className="font-bold">
                    {d.dailyTarget.done} / {d.dailyTarget.goal} activities
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <Panel title="Achievements" description="Badges you've earned" sample={d.isSample}>
          <AchievementGrid achievements={d.achievements} />
        </Panel>
      </div>

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Exam readiness"
          value={`${d.overallReadiness}%`}
          visual={<ProgressRing value={d.overallReadiness} size={56} stroke={7} label="Exam readiness" />}
        />
        <StatCard label="Questions this week" value={d.questionsThisWeek} icon={ListChecks} iconClassName="bg-brand-teal/10 text-[#0f766e]" />
        <StatCard label="Accuracy" value={`${d.averageAccuracy}%`} icon={Trophy} iconClassName="bg-brand-amber/15 text-[#b45309]" trend={d.accuracyTrend} />
        <StatCard label="Time learning" value={d.minutesThisWeek} suffix="mins this week" icon={Clock} iconClassName="bg-brand-purple/10 text-brand-purple" />
      </div>

      <section aria-labelledby="subjects-heading">
        <h2 id="subjects-heading" className="mb-4 flex items-center gap-2 text-lg font-semibold">
          My subjects {d.isSample && <SampleDataBadge />}
        </h2>
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {d.subjects.map((s) => (
            <SubjectCard
              key={s.key}
              name={s.name}
              theme={s.key}
              progress={s.progress}
              topicsCompleted={s.topicsCompleted}
              topicsTotal={s.topicsTotal}
              nextActivity={s.nextActivity}
            />
          ))}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="This week" description="Minutes learning and questions answered" sample={d.isSample} className="lg:col-span-2">
          <WeeklyActivityChart activity={d.activity} />
        </Panel>
        <Panel title="Practise next" description="Topics to strengthen" sample={d.isSample}>
          <WeakTopicsList topics={d.weakTopics} />
        </Panel>
      </div>

      <Panel
        title="My study tasks"
        description="Set by your parent"
        sample={d.isSample}
        action={<CalendarDays className="size-5 text-muted-foreground" aria-hidden />}
      >
        <TaskList tasks={d.tasks} />
      </Panel>
    </div>
  );
}
