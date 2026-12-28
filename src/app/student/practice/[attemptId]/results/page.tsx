import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Check, CircleCheck, CircleMinus, CircleX, Clock, Play } from "lucide-react";
import { ProgressRing } from "@/components/dashboard/progress-ring";
import { Markdown } from "@/components/learning/markdown";
import { QuestionDiagram } from "@/components/quiz/question-preview";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import { getAttempt } from "@/services/quizzes";
import { percent, type PracticeQuestion } from "@/services/quizzes/types";
import { RetryButton } from "./retry-button";

export const metadata: Metadata = { title: "Results" };

const UUID = /^[0-9a-f-]{36}$/i;

function message(pct: number) {
  if (pct === 100) return "Perfect score — brilliant work!";
  if (pct >= 80) return "Excellent! You really know this topic.";
  if (pct >= 60) return "Good job! A little more practice and you'll have it.";
  if (pct >= 40) return "Nice effort. Have a look at the explanations, then try again.";
  return "Keep going! Read the explanations below — every try helps you learn.";
}

function duration(from: string, to: string | null) {
  if (!to) return null;
  const s = Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 1000));
  const m = Math.floor(s / 60);
  return m ? `${m} min ${s % 60} s` : `${s} s`;
}

function YourAnswer({ q }: { q: PracticeQuestion }) {
  if (!q.answer) return <span className="text-muted-foreground">Not answered</span>;
  return <span className="font-medium">{q.answer.selectedOptionBody ?? q.answer.answerText}</span>;
}

function correctAnswer(q: PracticeQuestion) {
  if (!q.reveal) return null;
  if (q.options.length) return q.options.find((o) => o.id === q.reveal?.correctOptionId)?.body ?? null;
  return q.reveal.acceptedAnswers[0] ?? null;
}

export default async function ResultsPage({ params }: PageProps<"/student/practice/[attemptId]/results">) {
  const user = await requireRole("student");
  const { attemptId } = await params;
  if (!UUID.test(attemptId)) notFound();
  const a = await getAttempt(attemptId);
  if (!a || a.studentId !== user.id) notFound();
  if (a.status !== "completed") redirect(`/student/practice/${a.id}`);

  const pct = percent(a.correctCount, a.questionCount);
  const missed = a.questions.filter((q) => !q.answer?.isCorrect).length;
  const took = duration(a.startedAt, a.completedAt);

  return (
    <div className="mx-auto max-w-3xl">
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4">
        <Link href="/student/practice"><ArrowLeft aria-hidden /> Practice</Link>
      </Button>

      <section aria-labelledby="score-heading" className="rounded-2xl bg-white p-5 text-center shadow-card ring-1 ring-slate-900/5 sm:p-8">
        <p className="text-sm font-medium text-muted-foreground">{a.subjectName} · {a.topicName}</p>
        <h1 id="score-heading" className="mt-1 text-2xl font-bold sm:text-3xl">{message(pct)}</h1>
        <div className="mt-6 flex flex-col items-center gap-6 sm:flex-row sm:justify-center sm:gap-10">
          <ProgressRing value={pct} size={132} stroke={12} color={pct >= 60 ? "var(--success)" : "var(--brand-amber)"} label={`${pct}% correct`}>
            <span className="text-3xl font-bold tabular-nums">{pct}%</span>
          </ProgressRing>
          <dl className="grid grid-cols-3 gap-3 text-left sm:grid-cols-1 sm:gap-2">
            <div className="rounded-xl bg-success/10 px-3 py-2 sm:flex sm:items-center sm:gap-3">
              <dt className="text-xs text-muted-foreground sm:order-2 sm:text-sm">Correct</dt>
              <dd className="text-xl font-bold text-success tabular-nums">{a.correctCount}/{a.questionCount}</dd>
            </div>
            <div className="rounded-xl bg-slate-100 px-3 py-2 sm:flex sm:items-center sm:gap-3">
              <dt className="text-xs text-muted-foreground sm:order-2 sm:text-sm">Marks</dt>
              <dd className="text-xl font-bold tabular-nums">{a.score}/{a.maxScore}</dd>
            </div>
            <div className="rounded-xl bg-slate-100 px-3 py-2 sm:flex sm:items-center sm:gap-3">
              <dt className="text-xs text-muted-foreground sm:order-2 sm:text-sm">Time</dt>
              <dd className="flex items-center gap-1 text-xl font-bold tabular-nums"><Clock className="size-4 shrink-0" aria-hidden /> {took ?? "—"}</dd>
            </div>
          </dl>
        </div>
        <div className="mt-6 flex flex-col flex-wrap justify-center gap-3 sm:flex-row">
          {missed > 0 && <RetryButton attemptId={a.id} count={missed} />}
          <Button asChild size="lg" variant={missed > 0 ? "outline" : "default"} className="h-12 text-base">
            <Link href={`/student/practice/topic/${a.topicId}`}><Play aria-hidden /> Practise this topic again</Link>
          </Button>
        </div>
      </section>

      <section aria-labelledby="review-heading" className="mt-8">
        <h2 id="review-heading" className="mb-3 text-lg font-semibold">Check your answers</h2>
        <ol className="space-y-3">
          {a.questions.map((q, i) => {
            const right = q.answer?.isCorrect;
            const Icon = right ? CircleCheck : q.answer ? CircleX : CircleMinus;
            return (
              <li key={q.id}>
                <details className="group rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5" open={!right}>
                  <summary className="flex cursor-pointer list-none items-start gap-3 p-4 sm:p-5 [&::-webkit-details-marker]:hidden">
                    <Icon
                      className={cn("mt-0.5 size-5 shrink-0", right ? "text-success" : q.answer ? "text-destructive" : "text-muted-foreground")}
                      aria-label={right ? "Correct" : q.answer ? "Incorrect" : "Not answered"}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-muted-foreground">Question {i + 1}</span>
                      <span className="line-clamp-2 group-open:hidden">{q.stem.replace(/[*_`#>|]/g, "")}</span>
                    </span>
                  </summary>
                  <div className="space-y-3 border-t px-4 pt-3 pb-4 text-sm sm:px-5">
                    <div className="text-base [&_div]:text-base [&_p]:my-1.5">
                      <Markdown>{q.stem}</Markdown>
                    </div>
                    {q.diagramSvg && <QuestionDiagram svg={q.diagramSvg} label={`Diagram for question ${i + 1}`} />}
                    <p>Your answer: <YourAnswer q={q} /></p>
                    {!right && correctAnswer(q) && (
                      <p className="flex items-center gap-1.5">
                        <Check className="size-4 text-success" aria-hidden /> Correct answer: <span className="font-semibold">{correctAnswer(q)}</span>
                      </p>
                    )}
                    {q.reveal?.explanation && (
                      <div className="rounded-xl bg-brand-teal/5 p-3 ring-1 ring-brand-teal/20 [&_div]:text-sm [&_p]:my-1">
                        <Markdown>{q.reveal.explanation}</Markdown>
                      </div>
                    )}
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
