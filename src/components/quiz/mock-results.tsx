import Link from "next/link";
import { Check, CircleCheck, CircleMinus, CircleX, Clock, Flag } from "lucide-react";
import { ProgressRing } from "@/components/dashboard/progress-ring";
import { Markdown } from "@/components/learning/markdown";
import { QuestionDiagram } from "@/components/quiz/question-preview";
import { subjectTheme } from "@/lib/subject-theme";
import { cn } from "@/lib/utils";
import type { MockAttempt, MockQuestion } from "@/services/mocks/types";
import { percent } from "@/services/quizzes/types";

function duration(from: string, to: string | null) {
  if (!to) return "—";
  const s = Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 1000));
  const m = Math.floor(s / 60);
  return m ? `${m} min` : `${s} s`;
}

function correctAnswer(q: MockQuestion) {
  if (!q.reveal) return null;
  if (q.options.length) return q.options.find((o) => o.id === q.reveal?.correctOptionId)?.body ?? null;
  return q.reveal.acceptedAnswers[0] ?? null;
}

/**
 * A marked mock: score, results by subject and by topic (weakest first), and
 * every question with the right answer and explanation. Shared by the student
 * and parent views; `practiseHref` links weak topics to practice (students only).
 */
export function MockResults({ a, practiseHref }: { a: MockAttempt; practiseHref?: (topicId: string) => string }) {
  const pct = percent(a.score ?? 0, a.maxScore);
  return (
    <>
      <section aria-labelledby="score-heading" className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:p-8">
        <div className="flex flex-col items-center gap-6 text-center sm:flex-row sm:text-left">
          <ProgressRing value={pct} size={132} stroke={12} color={pct >= 60 ? "var(--success)" : "var(--brand-amber)"} label={`${pct}% of marks`}>
            <span className="text-3xl font-bold tabular-nums">{pct}%</span>
          </ProgressRing>
          <div className="min-w-0 flex-1">
            <h1 id="score-heading" className="text-2xl font-bold sm:text-3xl">{a.title}</h1>
            <dl className="mt-3 grid grid-cols-3 gap-3">
              <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-900/5"><dt className="text-xs text-muted-foreground">Marks</dt><dd className="text-xl font-bold tabular-nums">{a.score}/{a.maxScore}</dd></div>
              <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-900/5"><dt className="text-xs text-muted-foreground">Correct</dt><dd className="text-xl font-bold tabular-nums">{a.correctCount}/{a.questionCount}</dd></div>
              <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-900/5"><dt className="text-xs text-muted-foreground">Time</dt><dd className="flex items-center gap-1 text-xl font-bold tabular-nums"><Clock className="size-4 shrink-0" aria-hidden />{duration(a.startedAt, a.submittedAt)}</dd></div>
            </dl>
          </div>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="subj-heading" className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:p-6">
          <h2 id="subj-heading" className="mb-4 font-semibold">By subject</h2>
          <ul className="space-y-4">
            {(a.bySubject ?? []).map((s) => {
              const p = percent(s.score, s.maxScore);
              const theme = subjectTheme(s.themeKey);
              return (
                <li key={s.name}>
                  <div className="mb-1 flex items-baseline justify-between gap-2 text-sm">
                    <span className="font-medium">{s.name}</span>
                    <span className="tabular-nums"><span className="font-semibold">{p}%</span> <span className="text-muted-foreground">· {s.correct}/{s.total} correct</span></span>
                  </div>
                  <div className="h-2.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`${s.name}: ${p}%`}>
                    <div className={cn("h-full rounded-full", theme.bar)} style={{ width: `${p}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
        <section aria-labelledby="topic-heading" className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:p-6">
          <h2 id="topic-heading" className="mb-1 font-semibold">By topic</h2>
          <p className="mb-3 text-sm text-muted-foreground">Weakest first.</p>
          <ul className="divide-y text-sm">
            {(a.byTopic ?? []).map((t) => {
              const p = percent(t.correct, t.total);
              return (
                <li key={t.topicId} className="flex items-center gap-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{t.name}</span>
                    <span className="block text-xs text-muted-foreground">{t.subjectName}</span>
                  </span>
                  <span className={cn("shrink-0 font-semibold tabular-nums", p < 50 ? "text-destructive" : p < 80 ? "text-[#b45309]" : "text-success")}>
                    {t.correct}/{t.total}
                  </span>
                  {practiseHref && p < 80 && (
                    <Link href={practiseHref(t.topicId)} className="shrink-0 text-xs font-medium text-primary underline-offset-2 hover:underline">Practise</Link>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <section aria-labelledby="review-heading" className="mt-8">
        <h2 id="review-heading" className="mb-3 text-lg font-semibold">Every question</h2>
        <ol className="space-y-3">
          {a.questions.map((q, i) => {
            const answered = !!(q.answer?.selectedOptionId || q.answer?.answerText);
            const right = q.answer?.isCorrect;
            const Icon = right ? CircleCheck : answered ? CircleX : CircleMinus;
            return (
              <li key={q.id}>
                <details className="group rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5" open={!right}>
                  <summary className="flex cursor-pointer list-none items-start gap-3 p-4 sm:p-5 [&::-webkit-details-marker]:hidden">
                    <Icon className={cn("mt-0.5 size-5 shrink-0", right ? "text-success" : answered ? "text-destructive" : "text-muted-foreground")} aria-label={right ? "Correct" : answered ? "Incorrect" : "Not answered"} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                        Question {i + 1} · {q.topicName}
                        {q.answer?.flagged && <Flag className="size-3.5 fill-warning text-warning" aria-label="Flagged for review" />}
                      </span>
                      <span className="line-clamp-2 group-open:hidden">{q.stem.replace(/[*_`#>|]/g, "")}</span>
                    </span>
                  </summary>
                  <div className="space-y-3 border-t px-4 pt-3 pb-4 text-sm sm:px-5">
                    <div className="text-base [&_div]:text-base [&_p]:my-1.5"><Markdown>{q.stem}</Markdown></div>
                    {q.diagramSvg && <QuestionDiagram svg={q.diagramSvg} label={`Diagram for question ${i + 1}`} />}
                    <p>Answer given: {answered ? <span className="font-medium">{q.answer?.selectedOptionBody ?? q.answer?.answerText}</span> : <span className="text-muted-foreground">Not answered</span>}</p>
                    {!right && correctAnswer(q) && (
                      <p className="flex items-center gap-1.5"><Check className="size-4 text-success" aria-hidden /> Correct answer: <span className="font-semibold">{correctAnswer(q)}</span></p>
                    )}
                    {q.reveal?.explanation && (
                      <div className="rounded-xl bg-brand-teal/5 p-3 ring-1 ring-brand-teal/20 [&_div]:text-sm [&_p]:my-1"><Markdown>{q.reveal.explanation}</Markdown></div>
                    )}
                  </div>
                </details>
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}
