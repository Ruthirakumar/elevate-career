import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, CalendarPlus, Clock, FileDown, Flame, GraduationCap, ListChecks, MapPin, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProgressRing } from "@/components/dashboard/progress-ring";
import { StatCard } from "@/components/dashboard/stat-card";
import { NotConnected } from "@/components/dashboard/not-connected";
import {
  MockResultList,
  MockScoreChart,
  Panel,
  PracticeList,
  RecommendationList,
  SubjectBreakdown,
  TaskList,
  WeakTopicsList,
  WeeklyActivityChart,
} from "@/components/dashboard/widgets";
import { requireRole } from "@/lib/auth/session";
import { accuracyTrend, averageMockScore, overallProgress } from "@/lib/progress";
import { getStudentOverview } from "@/services/analytics/dashboard";
import { listMyChildren } from "@/services/family";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Child progress" };

export default async function ChildProgressPage({ params }: PageProps<"/parent/child/[childId]">) {
  const parent = await requireRole("parent");
  const { childId } = await params;

  // Ownership: only children linked to this parent (also enforced by RLS).
  const child = (await listMyChildren(parent.id)).find((c) => c.id === childId);
  if (!child) notFound();

  const o = await getStudentOverview(child.id);
  const base = `/parent/child/${child.id}`;

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/parent">
          <ArrowLeft aria-hidden /> All children
        </Link>
      </Button>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold sm:text-3xl">{child.displayName}&apos;s progress</h1>
          <p className="mt-2 flex flex-wrap gap-2 text-sm text-muted-foreground">
            <span className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-1">
              <GraduationCap className="size-3.5" aria-hidden /> Year {child.yearGroup}
            </span>
            {child.targetRegion && (
              <span className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-1">
                <MapPin className="size-3.5" aria-hidden /> {child.targetRegion}
              </span>
            )}
            {o && (
              <span className="flex items-center gap-1 rounded-full bg-orange-100 px-2.5 py-1 text-orange-700">
                <Flame className="size-3.5" aria-hidden /> {o.streakDays}-day streak
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link href={`${base}/report`}>
              <FileDown aria-hidden /> Progress report
            </Link>
          </Button>
          <Button asChild>
            <Link href={`${base}/planner`}>
              <CalendarDays aria-hidden /> Study planner
            </Link>
          </Button>
        </div>
      </div>

      {!o ? (
        <NotConnected what="Progress tracking" />
      ) : (
        <>
          {o.totals.answered === 0 && (
            <p className="rounded-xl bg-brand-blue/5 px-4 py-3 text-sm text-muted-foreground ring-1 ring-brand-blue/15">
              {child.displayName} hasn&apos;t answered any questions yet. Charts fill in as they practise. Set a first task in the{" "}
              <Link href={`${base}/planner`} className="font-medium text-primary hover:underline">study planner</Link>.
            </p>
          )}

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Topics mastered"
              value={`${overallProgress(o)}%`}
              visual={<ProgressRing value={overallProgress(o)} size={56} stroke={7} label="Topics mastered" />}
            />
            <StatCard
              label="Accuracy"
              value={o.totals.accuracy == null ? "—" : `${o.totals.accuracy}%`}
              icon={Trophy}
              iconClassName="bg-brand-amber/15 text-[#b45309]"
              trend={accuracyTrend(o) ?? undefined}
            />
            <StatCard label="Questions this week" value={o.totals.questionsThisWeek} icon={ListChecks} iconClassName="bg-brand-teal/10 text-[#0f766e]" />
            <StatCard label="Time learning" value={o.totals.minutesThisWeek} suffix="mins this week" icon={Clock} iconClassName="bg-brand-purple/10 text-brand-purple" />
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Subjects" description={`Mastered = ${o.settings.masteryThreshold}%+ over ${o.settings.masteryMinAnswers}+ answers`}>
              <SubjectBreakdown subjects={o.subjects} />
            </Panel>
            <Panel title="Topics needing help" description={`Below ${o.settings.weakThreshold}% after ${o.settings.weakMinAnswers}+ answers`}>
              <WeakTopicsList topics={o.weakTopics} />
            </Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Panel title="Suggested next" description="Rule-based, from recent scores" className="lg:col-span-1">
              <RecommendationList
                items={o.recommendations}
                action={(r) => (
                  <Button asChild size="icon" variant="ghost" aria-label={`Add ${r.topic} practice to the plan`} title="Add to plan">
                    <Link href={`${base}/planner?topic=${r.topicId}`}>
                      <CalendarPlus aria-hidden />
                    </Link>
                  </Button>
                )}
              />
            </Panel>
            <Panel
              title="Study tasks"
              description="This week and recent"
              className="lg:col-span-2"
              action={<Link href={`${base}/planner`} className="text-sm font-medium text-primary hover:underline">Open planner</Link>}
            >
              <TaskList tasks={o.tasks} today={o.today} empty="No tasks set. Use the planner to build a weekly plan." />
            </Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Panel
              title="Mock exam scores"
              description={averageMockScore(o) == null ? "Percentage per mock" : `Average of the last three: ${averageMockScore(o)}%`}
              className="lg:col-span-2"
            >
              <MockScoreChart results={o.mocks} />
            </Panel>
            <Panel title="Mock history">
              <MockResultList results={o.mocks} hrefFor={(id) => `${base}/mocks/${id}`} limit={8} />
            </Panel>
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Panel title="This week" description="Minutes learning and questions answered" className="lg:col-span-2">
              <WeeklyActivityChart activity={o.activity} />
            </Panel>
            <Panel title="Quiz history">
              <PracticeList items={o.practice} hrefFor={(id) => `${base}/practice/${id}`} limit={8} />
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
