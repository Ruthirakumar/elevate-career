import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, FileDown, GraduationCap, ListChecks, MapPin, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ProgressRing } from "@/components/dashboard/progress-ring";
import { SampleDataBadge } from "@/components/dashboard/sample-data-badge";
import { StatCard } from "@/components/dashboard/stat-card";
import {
  MockResultList,
  MockScoreChart,
  Panel,
  SubjectBreakdown,
  TaskList,
  WeakTopicsList,
  WeeklyActivityChart,
} from "@/components/dashboard/widgets";
import { requireRole } from "@/lib/auth/session";
import { getStudentDashboard } from "@/services/analytics/dashboard";
import { listMyChildren } from "@/services/family";

export const metadata: Metadata = { title: "Child progress" };

export default async function ChildProgressPage({ params }: PageProps<"/parent/child/[childId]">) {
  const parent = await requireRole("parent");
  const { childId } = await params;

  // Ownership: only children linked to this parent (also enforced by RLS).
  const child = (await listMyChildren(parent.id)).find((c) => c.id === childId);
  if (!child) notFound();

  const d = await getStudentDashboard(child.id);

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/parent">
          <ArrowLeft aria-hidden /> All children
        </Link>
      </Button>

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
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
          </p>
        </div>
        <Button variant="outline" disabled title="PDF reports are coming soon">
          <FileDown aria-hidden /> Download report (soon)
        </Button>
      </div>

      {d.isSample && (
        <p className="flex flex-wrap items-center gap-2 rounded-xl bg-warning/10 px-4 py-3 text-sm text-[#92400e]">
          <SampleDataBadge />
          {child.displayName} hasn&apos;t practised yet, so these figures are examples of what you&apos;ll see.
        </p>
      )}

      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Exam readiness"
          value={`${d.overallReadiness}%`}
          visual={<ProgressRing value={d.overallReadiness} size={56} stroke={7} label="Exam readiness" />}
        />
        <StatCard label="Accuracy" value={`${d.averageAccuracy}%`} icon={Trophy} iconClassName="bg-brand-amber/15 text-[#b45309]" trend={d.accuracyTrend} />
        <StatCard label="Questions this week" value={d.questionsThisWeek} icon={ListChecks} iconClassName="bg-brand-teal/10 text-[#0f766e]" />
        <StatCard label="Time learning" value={d.minutesThisWeek} suffix="mins this week" icon={Clock} iconClassName="bg-brand-purple/10 text-brand-purple" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Subjects" description="Topics mastered and recent accuracy" sample={d.isSample}>
          <SubjectBreakdown subjects={d.subjects} />
        </Panel>
        <Panel title="Topics needing help" description="Lowest accuracy, with enough answers to be reliable" sample={d.isSample}>
          <WeakTopicsList topics={d.weakTopics} />
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Mock exam scores" description="Percentage per mock" sample={d.isSample} className="lg:col-span-2">
          <MockScoreChart results={d.mockResults} />
        </Panel>
        <Panel title="Latest mocks" sample={d.isSample}>
          <MockResultList results={d.mockResults} />
        </Panel>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="This week" description="Minutes learning and questions answered" sample={d.isSample} className="lg:col-span-2">
          <WeeklyActivityChart activity={d.activity} />
        </Panel>
        <Panel title="Study tasks" description="Planner arrives soon" sample={d.isSample}>
          <TaskList tasks={d.tasks} />
        </Panel>
      </div>
    </div>
  );
}
