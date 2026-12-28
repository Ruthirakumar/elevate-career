import { Check, CircleCheck, CircleMinus, CircleX } from "lucide-react";
import { Markdown } from "@/components/learning/markdown";
import { QuestionDiagram } from "@/components/quiz/question-preview";
import { cn } from "@/lib/utils";
import type { PracticeQuestion } from "@/services/quizzes/types";

function YourAnswer({ q }: { q: PracticeQuestion }) {
  if (!q.answer) return <span className="text-muted-foreground">Not answered</span>;
  return <span className="font-medium">{q.answer.selectedOptionBody ?? q.answer.answerText}</span>;
}

function correctAnswer(q: PracticeQuestion) {
  if (!q.reveal) return null;
  if (q.options.length) return q.options.find((o) => o.id === q.reveal?.correctOptionId)?.body ?? null;
  return q.reveal.acceptedAnswers[0] ?? null;
}

/** Every question of a finished practice session, with the answer given, the right answer and the explanation. */
export function PracticeReview({ questions, heading, answerLabel = "Your answer" }: { questions: PracticeQuestion[]; heading: string; answerLabel?: string }) {
  return (
      <section aria-labelledby="review-heading" className="mt-8">
        <h2 id="review-heading" className="mb-3 text-lg font-semibold">{heading}</h2>
        <ol className="space-y-3">
          {questions.map((q, i) => {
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
                    <p>{answerLabel}: <YourAnswer q={q} /></p>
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
  );
}
