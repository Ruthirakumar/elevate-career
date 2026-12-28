"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { ArrowLeft, ArrowRight, Check, CircleCheck, CircleX, Flag, Loader2, Timer, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Markdown } from "@/components/learning/markdown";
import { QuestionDiagram } from "@/components/quiz/question-preview";
import { cn } from "@/lib/utils";
import type { Attempt, PracticeQuestion } from "@/services/quizzes/types";
import { finishAttemptAction, submitAnswerAction } from "../actions";

const LETTERS = "ABCDEF";
const OPTION_TYPES = new Set(["multiple_choice", "true_false", "visual"]);

function formatClock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Counts down to the deadline; calls onExpire once when it passes. */
function useCountdown(deadline: string | null, onExpire: () => void) {
  const [now, setNow] = useState(() => Date.now());
  const fired = useRef(false);
  useEffect(() => {
    if (!deadline) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [deadline]);
  const left = deadline ? new Date(deadline).getTime() - now : null;
  useEffect(() => {
    if (left !== null && left <= 0 && !fired.current) {
      fired.current = true;
      onExpire();
    }
  }, [left, onExpire]);
  return left;
}

export function QuizPlayer({ attempt }: { attempt: Attempt }) {
  const [questions, setQuestions] = useState<PracticeQuestion[]>(attempt.questions);
  const firstOpen = questions.findIndex((q) => !q.answer);
  const [index, setIndex] = useState(firstOpen === -1 ? 0 : firstOpen);
  const [choice, setChoice] = useState<string | null>(null);
  const [typed, setTyped] = useState("");
  const [checking, startChecking] = useTransition();
  const [finishing, startFinishing] = useTransition();
  const shownAt = useRef(0);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // When each question appears, for "time spent" on the answer.
  useEffect(() => {
    shownAt.current = Date.now();
  }, [index]);

  const q = questions[index];
  const answered = questions.filter((x) => x.answer).length;
  const correct = questions.filter((x) => x.answer?.isCorrect).length;
  const usesOptions = OPTION_TYPES.has(q.type);

  const finish = useCallback(
    (reason?: string) =>
      startFinishing(async () => {
        if (reason) toast.info(reason);
        const r = await finishAttemptAction(attempt.id);
        if (r && !r.ok) toast.error(r.message);
      }),
    [attempt.id],
  );
  const left = useCountdown(attempt.deadline, useCallback(() => finish("Time's up! Here's how you did."), [finish]));

  const go = (i: number) => {
    setIndex(i);
    setChoice(null);
    setTyped("");
    // Move focus to the new question for keyboard and screen-reader users.
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  const check = () =>
    startChecking(async () => {
      const r = await submitAnswerAction({
        attemptId: attempt.id,
        questionId: q.id,
        optionId: usesOptions ? choice : null,
        text: usesOptions ? null : typed,
        seconds: Math.min(7200, Math.round((Date.now() - shownAt.current) / 1000)),
      });
      if (!r.ok) {
        toast.error(r.message);
        return;
      }
      const f = r.feedback;
      if (f.timeUp) {
        finish("Time's up! Here's how you did.");
        return;
      }
      setQuestions((qs) =>
        qs.map((x) =>
          x.id !== q.id
            ? x
            : {
                ...x,
                answer: {
                  selectedOptionId: usesOptions ? choice : null,
                  selectedOptionBody: usesOptions ? (x.options.find((o) => o.id === choice)?.body ?? null) : null,
                  answerText: usesOptions ? null : typed.trim(),
                  isCorrect: f.isCorrect,
                  marksAwarded: f.marksAwarded,
                },
                reveal: { correctOptionId: f.correctOptionId, acceptedAnswers: f.acceptedAnswers, explanation: f.explanation },
              },
        ),
      );
    });

  const canCheck = !q.answer && (usesOptions ? !!choice : typed.trim().length > 0);
  const allDone = answered === questions.length;
  const after = questions.findIndex((x, i) => i > index && !x.answer);
  const nextOpen = after !== -1 ? after : questions.findIndex((x) => !x.answer);

  return (
    <div className="mx-auto max-w-3xl">
      {/* Header: progress and timer */}
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-muted-foreground">
            {attempt.subjectName} · {attempt.topicName}
          </p>
          <p className="text-sm tabular-nums" aria-live="polite">
            {answered} of {questions.length} answered · {correct} correct
          </p>
        </div>
        {left !== null && (
          <p
            className={cn(
              "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold tabular-nums ring-1",
              left < 60_000 ? "bg-destructive/10 text-destructive ring-destructive/30" : "bg-white ring-slate-900/10",
            )}
            role="timer"
            aria-label={`Time left ${formatClock(left)}`}
          >
            <Timer className="size-4" aria-hidden /> {formatClock(left)}
          </p>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={finishing}
          onClick={() => {
            const open = questions.length - answered;
            if (open > 0 && !confirm(`You have ${open} question${open === 1 ? "" : "s"} left. Finish anyway?`)) return;
            finish();
          }}
        >
          {finishing ? <Loader2 className="animate-spin" aria-hidden /> : <Flag aria-hidden />} Finish
        </Button>
      </div>
      <Progress value={(answered / questions.length) * 100} aria-label={`${answered} of ${questions.length} answered`} className="mb-4" />

      {/* Question navigator */}
      <nav aria-label="Questions" className="-mx-4 mb-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        <ol className="flex w-max gap-1.5 sm:w-auto sm:flex-wrap">
          {questions.map((x, i) => (
            <li key={x.id}>
              <button
                type="button"
                onClick={() => go(i)}
                aria-current={i === index ? "step" : undefined}
                aria-label={`Question ${i + 1}${x.answer ? (x.answer.isCorrect ? ", correct" : ", incorrect") : ", not answered"}`}
                className={cn(
                  "grid size-10 place-items-center rounded-xl text-sm font-semibold ring-1 transition",
                  x.answer?.isCorrect && "bg-success/15 text-success ring-success/40",
                  x.answer && !x.answer.isCorrect && "bg-destructive/10 text-destructive ring-destructive/30",
                  !x.answer && "bg-white ring-slate-900/10 hover:bg-slate-50",
                  i === index && "ring-2 ring-primary",
                )}
              >
                {i + 1}
              </button>
            </li>
          ))}
        </ol>
      </nav>

      {/* The question */}
      <section aria-labelledby="q-heading" className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:p-7">
        <h2 id="q-heading" ref={headingRef} tabIndex={-1} className="mb-3 text-sm font-semibold text-muted-foreground outline-none">
          Question {index + 1} of {questions.length}
          <span className="font-normal"> · {q.marks} mark{q.marks === 1 ? "" : "s"}</span>
        </h2>
        <div className="text-lg [&_div]:text-lg [&_p]:my-2">
          <Markdown>{q.stem}</Markdown>
        </div>
        {q.diagramSvg && (
          <div className="mt-4">
            <QuestionDiagram svg={q.diagramSvg} label={`Diagram for question ${index + 1}`} />
          </div>
        )}

        <div className="mt-5">
          {usesOptions ? (
            <fieldset disabled={!!q.answer || checking}>
              <legend className="sr-only">Choose an answer</legend>
              <div className={cn("grid gap-2.5", q.type === "true_false" ? "grid-cols-2" : "sm:grid-cols-2")}>
                {q.options.map((o, i) => {
                  const selected = q.answer ? q.answer.selectedOptionId === o.id : choice === o.id;
                  const isRight = q.reveal?.correctOptionId === o.id;
                  const isWrongPick = !!q.answer && selected && !q.answer.isCorrect;
                  return (
                    <label
                      key={o.id}
                      className={cn(
                        "flex min-h-14 cursor-pointer items-center gap-3 rounded-xl px-4 py-3 text-base ring-1 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                        !q.answer && (selected ? "bg-primary/10 ring-2 ring-primary" : "bg-white ring-slate-900/15 hover:bg-slate-50"),
                        q.answer && isRight && "bg-success/10 ring-2 ring-success",
                        isWrongPick && "bg-destructive/10 ring-2 ring-destructive",
                        q.answer && !isRight && !isWrongPick && "bg-white opacity-70 ring-slate-900/10",
                        q.answer && "cursor-default",
                      )}
                    >
                      <input
                        type="radio"
                        name={`q-${q.id}`}
                        value={o.id}
                        checked={selected}
                        onChange={() => setChoice(o.id)}
                        className="sr-only"
                      />
                      <span
                        aria-hidden
                        className={cn(
                          "grid size-8 shrink-0 place-items-center rounded-lg text-sm font-bold",
                          q.answer && isRight ? "bg-success text-white" : isWrongPick ? "bg-destructive text-white" : selected ? "bg-primary text-white" : "bg-muted text-muted-foreground",
                        )}
                      >
                        {q.answer && isRight ? <Check className="size-4" /> : isWrongPick ? <X className="size-4" /> : LETTERS[i]}
                      </span>
                      <span className="min-w-0 flex-1 break-words">{o.body}</span>
                      {q.answer && isRight && <span className="sr-only">(correct answer)</span>}
                      {isWrongPick && <span className="sr-only">(your answer)</span>}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ) : (
            <div className="space-y-2">
              <label htmlFor={`a-${q.id}`} className="text-sm font-semibold">
                {q.type === "numerical" ? "Type your answer as a number" : q.type === "sequence" ? "Type the sequence, separated by commas" : "Type your answer"}
              </label>
              <Input
                id={`a-${q.id}`}
                value={q.answer ? (q.answer.answerText ?? "") : typed}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && canCheck && !checking) {
                    e.preventDefault();
                    check();
                  }
                }}
                disabled={!!q.answer || checking}
                inputMode={q.type === "numerical" ? "decimal" : "text"}
                autoComplete="off"
                spellCheck={false}
                maxLength={200}
                className={cn(
                  "h-14 text-lg",
                  q.answer?.isCorrect && "border-success bg-success/5",
                  q.answer && !q.answer.isCorrect && "border-destructive bg-destructive/5",
                )}
              />
            </div>
          )}
        </div>

        {/* Feedback */}
        {q.answer && q.reveal && (
          <div
            role="status"
            className={cn(
              "mt-5 rounded-xl p-4 ring-1",
              q.answer.isCorrect ? "bg-success/10 ring-success/30" : "bg-warning/10 ring-warning/30",
            )}
          >
            <p className={cn("flex items-center gap-2 font-semibold", q.answer.isCorrect ? "text-success" : "text-[#b45309]")}>
              {q.answer.isCorrect ? <CircleCheck className="size-5" aria-hidden /> : <CircleX className="size-5" aria-hidden />}
              {q.answer.isCorrect
                ? `Correct! +${q.answer.marksAwarded} mark${q.answer.marksAwarded === 1 ? "" : "s"}`
                : "Not quite."}
            </p>
            {!q.answer.isCorrect && !usesOptions && q.reveal.acceptedAnswers[0] && (
              <p className="mt-1 text-sm">
                The answer is <span className="font-semibold">{q.reveal.acceptedAnswers[0]}</span>.
              </p>
            )}
            {q.reveal.explanation && (
              <div className="mt-2 text-sm [&_div]:text-sm [&_p]:my-1.5">
                <Markdown>{q.reveal.explanation}</Markdown>
              </div>
            )}
          </div>
        )}

        {/* Actions */}
        <div className="mt-6 flex flex-wrap items-center gap-3">
          {index > 0 && (
            <Button type="button" variant="ghost" onClick={() => go(index - 1)}>
              <ArrowLeft aria-hidden /> Back
            </Button>
          )}
          <div className="ml-auto flex flex-1 justify-end gap-3 sm:flex-none">
            {!q.answer ? (
              <Button type="button" size="lg" className="h-12 flex-1 text-base sm:flex-none sm:px-8" disabled={!canCheck || checking} onClick={check}>
                {checking && <Loader2 className="animate-spin" aria-hidden />} Check answer
              </Button>
            ) : !allDone ? (
              <Button type="button" size="lg" className="h-12 flex-1 text-base sm:flex-none sm:px-8" onClick={() => go(nextOpen)}>
                Next question <ArrowRight aria-hidden />
              </Button>
            ) : (
              <Button type="button" size="lg" className="h-12 flex-1 text-base sm:flex-none sm:px-8" disabled={finishing} onClick={() => finish()}>
                {finishing && <Loader2 className="animate-spin" aria-hidden />} See my results <ArrowRight aria-hidden />
              </Button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
