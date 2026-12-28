import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { NotConnected } from "@/components/dashboard/not-connected";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { averageMockScore, overallProgress, subjectProgress } from "@/lib/progress";
import { getStudentOverview } from "@/services/analytics/dashboard";
import { getMyChild } from "@/services/family";
import { ACTIVITY_LABEL } from "@/types/dashboard";
import { PrintButton } from "./print-button";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Progress report" };

const date = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" });
const pct = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0);
const REASON = { weak: "Below the accuracy bar", stale: "Not practised for two weeks", new: "Not started yet" } as const;

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="break-inside-avoid">
      <h2 className="mb-2 border-b pb-1 text-base font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Table({ head, rows, empty }: { head: string[]; rows: React.ReactNode[][]; empty: string }) {
  if (!rows.length) return <p className="text-sm text-muted-foreground">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="text-xs text-muted-foreground">
            {head.map((h, i) => <th key={h} scope="col" className={i ? "px-2 py-1.5 text-right font-medium" : "py-1.5 pr-2 font-medium"}>{h}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => <td key={j} className={j ? "px-2 py-1.5 text-right tabular-nums" : "py-1.5 pr-2"}>{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** A printable summary of one child's progress. "Save as PDF" in the print dialog makes the PDF. */
export default async function ReportPage({ params }: PageProps<"/parent/child/[childId]/report">) {
  const parent = await requireRole("parent");
  const { childId } = await params;
  const child = await getMyChild(parent.id, childId);
  if (!child) notFound();
  const o = await getStudentOverview(child.id);
  const base = `/parent/child/${child.id}`;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Button asChild variant="ghost" size="sm" className="-ml-2">
          <Link href={base}><ArrowLeft aria-hidden /> {child.displayName}&apos;s progress</Link>
        </Button>
        {o && <PrintButton />}
      </div>

      {!o ? (
        <NotConnected what="Progress reports" />
      ) : (
        <article className="space-y-6 rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:p-8 print:rounded-none print:p-0 print:shadow-none print:ring-0">
          <header className="flex flex-wrap items-start justify-between gap-4 border-b pb-4">
            <div>
              <Logo size="sm" />
              <h1 className="mt-3 text-2xl font-bold">Progress report: {child.displayName}</h1>
              <p className="text-sm text-muted-foreground">
                Year {child.yearGroup}{child.targetRegion ? ` · ${child.targetRegion}` : ""} · {date(o.generatedAt)}
              </p>
            </div>
          </header>

          <Section title="Summary">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Topics mastered", `${overallProgress(o)}%`],
                ["Overall accuracy", o.totals.accuracy == null ? "—" : `${o.totals.accuracy}%`],
                ["Questions answered", o.totals.answered],
                ["Learning streak", `${o.streakDays} days`],
                ["Practice sessions", o.totals.practiceSessions],
                ["Mock exams", o.totals.mocksTaken],
                ["Avg. recent mock", averageMockScore(o) == null ? "—" : `${averageMockScore(o)}%`],
                ["This week", `${o.totals.minutesThisWeek} mins`],
              ].map(([k, v]) => (
                <div key={k as string} className="rounded-xl bg-muted/60 px-3 py-2">
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="text-lg font-bold tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          </Section>

          <Section title="Subjects">
            <Table
              head={["Subject", "Mastered", "Started", "Accuracy"]}
              rows={o.subjects.map((s) => [
                s.name,
                `${s.topicsMastered}/${s.topicsTotal} (${subjectProgress(s)}%)`,
                s.topicsStarted,
                s.accuracy == null ? "—" : `${s.accuracy}%`,
              ])}
              empty="No subjects yet."
            />
            <p className="mt-2 text-xs text-muted-foreground">
              A topic counts as mastered at {o.settings.masteryThreshold}% or more over at least {o.settings.masteryMinAnswers} answers.
            </p>
          </Section>

          <Section title="Topics needing help">
            <Table
              head={["Topic", "Subject", "Answered", "Accuracy"]}
              rows={o.weakTopics.map((t) => [t.topic, t.subjectName, t.answered, `${t.accuracy}%`])}
              empty={`No weak topics: nothing is below ${o.settings.weakThreshold}% with ${o.settings.weakMinAnswers}+ answers.`}
            />
          </Section>

          <Section title="Suggested next steps">
            {o.recommendations.length ? (
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {o.recommendations.map((r) => (
                  <li key={`${r.reason}-${r.topicId}`}>
                    <strong>{r.topic}</strong> ({r.subjectName}): {REASON[r.reason]}{r.accuracy != null ? `, ${r.accuracy}%` : ""}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No suggestions right now.</p>
            )}
          </Section>

          <Section title="Mock exams">
            <Table
              head={["Mock", "Date", "Correct", "Score"]}
              rows={o.mocks.slice(0, 10).map((m) => [m.title, date(m.submittedAt), `${m.correct}/${m.questions}`, `${m.score}/${m.maxScore} (${pct(m.score, m.maxScore)}%)`])}
              empty="No mock exams sat yet."
            />
          </Section>

          <Section title="Recent practice">
            <Table
              head={["Topic", "Subject", "Date", "Correct"]}
              rows={o.practice.slice(0, 10).map((a) => [a.topic, a.subjectName, date(a.completedAt), `${a.correct}/${a.questions} (${pct(a.correct, a.questions)}%)`])}
              empty="No practice sessions yet."
            />
          </Section>

          <Section title="Study tasks (recent and upcoming)">
            <Table
              head={["Task", "Type", "Due", "Status"]}
              rows={o.tasks.map((t) => [t.title, ACTIVITY_LABEL[t.activity], date(t.dueDate), t.completedAt ? "Done" : `${t.progress}%`])}
              empty="No study tasks set."
            />
          </Section>

          <footer className="border-t pt-3 text-xs text-muted-foreground">
            Generated by Elevate on {date(o.generatedAt)}. Figures come from {child.displayName}&apos;s own answers in practice and mock exams.
            This report is private to you. Please don&apos;t share it publicly.
          </footer>
        </article>
      )}
    </div>
  );
}
