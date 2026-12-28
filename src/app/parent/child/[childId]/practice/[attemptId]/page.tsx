import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ProgressRing } from "@/components/dashboard/progress-ring";
import { PracticeReview } from "@/components/quiz/practice-review";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { getMyChild } from "@/services/family";
import { getAttempt } from "@/services/quizzes";
import { percent } from "@/services/quizzes/types";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Quiz result" };

const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }) : "—";

export default async function ChildPracticeResultPage({ params }: PageProps<"/parent/child/[childId]/practice/[attemptId]">) {
  const parent = await requireRole("parent");
  const { childId, attemptId } = await params;
  const child = await getMyChild(parent.id, childId);
  if (!child || !/^[0-9a-f-]{36}$/i.test(attemptId)) notFound();
  const a = await getAttempt(attemptId);
  if (!a || a.studentId !== child.id || a.status !== "completed") notFound();
  const pct = percent(a.correctCount, a.questionCount);

  return (
    <div className="mx-auto max-w-3xl">
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4">
        <Link href={`/parent/child/${child.id}`}><ArrowLeft aria-hidden /> {child.displayName}&apos;s progress</Link>
      </Button>
      <section className="flex flex-col items-center gap-5 rounded-2xl bg-white p-5 text-center shadow-card ring-1 ring-slate-900/5 sm:flex-row sm:p-8 sm:text-left">
        <ProgressRing value={pct} size={112} stroke={10} color={pct >= 60 ? "var(--success)" : "var(--brand-amber)"} label={`${pct}% correct`}>
          <span className="text-2xl font-bold tabular-nums">{pct}%</span>
        </ProgressRing>
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted-foreground">{a.subjectName}</p>
          <h1 className="text-2xl font-bold">{a.topicName}</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {a.correctCount} of {a.questionCount} correct · {a.score}/{a.maxScore} marks · finished {when(a.completedAt)}
          </p>
        </div>
      </section>
      <PracticeReview questions={a.questions} heading="Questions and answers" answerLabel={`${child.displayName}'s answer`} />
    </div>
  );
}
