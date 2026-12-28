import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarDays, UserPlus } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { ProgressRing } from "@/components/dashboard/progress-ring";
import { NotConnected } from "@/components/dashboard/not-connected";
import { requireRole } from "@/lib/auth/session";
import { subjectTheme } from "@/lib/subject-theme";
import { overallProgress } from "@/lib/progress";
import { getStudentOverview } from "@/services/analytics/dashboard";
import { listMyChildren } from "@/services/family";
import { ChildCard } from "./child-card";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Parent dashboard" };

export default async function ParentHome() {
  const user = await requireRole("parent");
  const children = await listMyChildren(user.id);
  const overviews = await Promise.all(children.map((c) => getStudentOverview(c.id)));
  const connected = overviews.every((o) => o !== null);

  return (
    <>
      <PageHeader
        title={`Hello, ${user.displayName}`}
        description="Follow each child's progress and see where to help next."
        actions={
          <Button asChild variant={children.length ? "outline" : "default"}>
            <Link href="/parent/children">
              <UserPlus aria-hidden /> {children.length ? "Manage children" : "Add a child"}
            </Link>
          </Button>
        }
      />

      {children.length === 0 ? (
        <div className="rounded-3xl bg-white p-8 text-center shadow-card ring-1 ring-slate-900/5 sm:p-12">
          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-brand-blue/10 text-brand-blue">
            <UserPlus className="size-7" aria-hidden />
          </span>
          <h2 className="mt-5 text-xl font-semibold">Add your first child</h2>
          <p className="mx-auto mt-2 max-w-md text-muted-foreground">
            Choose a username and password for them. They&apos;ll use these to log in. No email
            address needed.
          </p>
          <Button asChild size="lg" className="mt-6">
            <Link href="/parent/children">
              Add a child <ArrowRight aria-hidden />
            </Link>
          </Button>
        </div>
      ) : (
        <section aria-labelledby="children-heading">
          <h2 id="children-heading" className="mb-4 flex flex-wrap items-center gap-2 text-lg font-semibold">
            Your children
          </h2>
          {!connected && <div className="mb-4"><NotConnected what="Progress tracking" /></div>}
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {children.map((c, i) => {
              const o = overviews[i];
              const progress = o ? overallProgress(o) : 0;
              const weakest = o?.weakTopics[0];
              const dueToday = o?.tasks.filter((t) => !t.completedAt && t.dueDate <= o.today).length ?? 0;
              return (
                <ChildCard
                  key={c.id}
                  child={c}
                  footer={
                    <div className="w-full space-y-4">
                      {o && (
                        <div className="flex items-center gap-4">
                          <div className="flex flex-col items-center gap-1">
                            <ProgressRing value={progress} size={64} stroke={7} label={`${c.displayName}'s topics mastered`}>
                              <span className="text-sm font-bold">{progress}%</span>
                            </ProgressRing>
                            <span className="text-xs text-muted-foreground" aria-hidden>
                              Mastered
                            </span>
                          </div>
                          <dl className="grid flex-1 grid-cols-2 gap-2 text-sm">
                            <div>
                              <dt className="text-xs text-muted-foreground">Accuracy</dt>
                              <dd className="font-semibold">{o.totals.accuracy == null ? "—" : `${o.totals.accuracy}%`}</dd>
                            </div>
                            <div>
                              <dt className="text-xs text-muted-foreground">This week</dt>
                              <dd className="font-semibold">{o.totals.minutesThisWeek} mins</dd>
                            </div>
                            <div>
                              <dt className="text-xs text-muted-foreground">Streak</dt>
                              <dd className="font-semibold">{o.streakDays} {o.streakDays === 1 ? "day" : "days"}</dd>
                            </div>
                            <div>
                              <dt className="text-xs text-muted-foreground">Tasks due</dt>
                              <dd className="font-semibold">{dueToday}</dd>
                            </div>
                          </dl>
                        </div>
                      )}
                      {o && o.totals.answered === 0 && (
                        <p className="rounded-xl bg-muted px-3 py-2 text-xs text-muted-foreground">
                          {c.displayName} hasn&apos;t practised yet. Set a first task in the planner.
                        </p>
                      )}
                      {weakest && (
                        <p className="rounded-xl bg-warning/10 px-3 py-2 text-xs text-[#92400e]">
                          Needs help with <strong>{weakest.topic}</strong>{" "}
                          <span className={subjectTheme(weakest.themeKey).text}>({weakest.subjectName})</span>
                        </p>
                      )}
                      <div className="grid grid-cols-2 gap-2">
                        <Button asChild variant="outline">
                          <Link href={`/parent/child/${c.id}/planner`}>
                            <CalendarDays aria-hidden /> Planner
                          </Link>
                        </Button>
                        <Button asChild>
                          <Link href={`/parent/child/${c.id}`}>
                            Progress <ArrowRight aria-hidden />
                          </Link>
                        </Button>
                      </div>
                    </div>
                  }
                />
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
