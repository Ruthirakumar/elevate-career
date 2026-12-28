"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { ArrowLeft, ArrowRight, Check, CloudOff, Flag, Loader2, Send, Timer } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Markdown } from "@/components/learning/markdown";
import { QuestionDiagram } from "@/components/quiz/question-preview";
import { cn } from "@/lib/utils";
import type { MockAttempt, MockQuestion } from "@/services/mocks/types";
import { saveMockAnswerAction, submitMockAction } from "../../actions";

const LETTERS = "ABCDEF";
const OPTION_TYPES = new Set(["multiple_choice", "true_false", "visual"]);

type Local = { optionId: string | null; text: string; flagged: boolean };
type SaveState = "idle" | "saving" | "saved" | "error";

function formatClock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s % 60).padStart(2, "0")}`;
}

const isAnswered = (l: Local) => !!l.optionId || l.text.trim().length > 0;

export function ExamPlayer({ attempt }: { attempt: MockAttempt }) {
  const questions: MockQuestion[] = attempt.questions;
  const [answers, setAnswers] = useState<Record<string, Local>>(() =>
    Object.fromEntries(
      questions.map((q) => [q.id, { optionId: q.answer?.selectedOptionId ?? null, text: q.answer?.answerText ?? "", flagged: q.answer?.flagged ?? false }]),
    ),
  );
  const [index, setIndex] = useState(0);
  const [save, setSave] = useState<SaveState>("idle");
  const [reviewing, setReviewing] = useState(false);
  const [submitting, startSubmit] = useTransition();
  const [now, setNow] = useState(() => Date.now());
  const headingRef = useRef<HTMLHeadingElement>(null);
  const textTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handedIn = useRef(false);
  // Saves for one question run in order, so a slow early save can't overwrite a later one.
  const queue = useRef(Promise.resolve());

  const q = questions[index];
  const local = answers[q.id];
  const usesOptions = OPTION_TYPES.has(q.type);
  const answeredCount = questions.filter((x) => isAnswered(answers[x.id])).length;
  const flaggedCount = questions.filter((x) => answers[x.id].flagged).length;
  const left = new Date(attempt.deadline).getTime() - now;

  const handIn = useCallback(
    (reason?: string) => {
      if (handedIn.current) return;
      handedIn.current = true;
      if (reason) toast.info(reason);
      startSubmit(async () => {
        await queue.current;
        const r = await submitMockAction(attempt.id);
        if (r && !r.ok) {
          handedIn.current = false;
          toast.error(r.message);
        }
      });
    },
    [attempt.id],
  );

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (left <= 0) handIn("Time's up! Your paper has been handed in.");
  }, [left, handIn]);

  const persist = (questionId: string, next: Local) => {
    setSave("saving");
    queue.current = queue.current.then(async () => {
      const r = await saveMockAnswerAction({
        attemptId: attempt.id,
        questionId,
        optionId: next.optionId,
        text: next.optionId ? null : next.text.trim() || null,
        flagged: next.flagged,
      });
      if (!r.ok) {
        setSave("error");
        toast.error(r.message);
      } else if (r.timeUp) {
        handIn("Time's up! Your paper has been handed in.");
      } else {
        setSave("saved");
      }
    });
  };

  const update = (patch: Partial<Local>, debounce = false) => {
    const next = { ...local, ...patch };
    setAnswers((a) => ({ ...a, [q.id]: next }));
    if (textTimer.current) clearTimeout(textTimer.current);
    if (debounce) textTimer.current = setTimeout(() => persist(q.id, next), 700);
    else persist(q.id, next);
  };

  const go = (i: number) => {
    if (textTimer.current) {
      // Save typing straight away when moving on.
      clearTimeout(textTimer.current);
      textTimer.current = null;
      persist(q.id, answers[q.id]);
    }
    setReviewing(false);
    setIndex(i);
    requestAnimationFrame(() => headingRef.current?.focus());
  };

  return (
    <div className="mx-auto max-w-3xl">
      {/* Header */}
      <div className="sticky top-16 z-20 -mx-4 mb-4 border-b bg-background/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:px-5">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{attempt.title}</p>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground" aria-live="polite">
              {answeredCount} of {questions.length} answered{flaggedCount ? ` · ${flaggedCount} flagged` : ""}
              {save === "saving" && <><Loader2 className="size-3 animate-spin" aria-hidden /> Saving…</>}
              {save === "saved" && <><Check className="size-3 text-success" aria-hidden /> Saved</>}
              {save === "error" && <span className="flex items-center gap-1 text-destructive"><CloudOff className="size-3" aria-hidden /> Not saved</span>}
            </p>
          </div>
          <p
            role="timer"
            aria-label={`Time left ${formatClock(left)}`}
            className={cn(
              "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-semibold tabular-nums ring-1",
              left < 5 * 60_000 ? "bg-destructive/10 text-destructive ring-destructive/30" : "bg-white ring-slate-900/10",
            )}
          >
            <Timer className="size-4" aria-hidden /> {formatClock(left)}
          </p>
          <Button type="button" size="sm" onClick={() => setReviewing(true)} disabled={submitting}>
            <Send aria-hidden /> Hand in
          </Button>
        </div>
      </div>

      {/* Hand-in check */}
      {reviewing && (
        <section aria-labelledby="handin-heading" className="mb-4 rounded-2xl bg-white p-5 shadow-card ring-2 ring-primary sm:p-6">
          <h2 id="handin-heading" className="text-lg font-semibold">Ready to hand in?</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            You&apos;ve answered {answeredCount} of {questions.length} questions
            {flaggedCount ? ` and flagged ${flaggedCount} to review` : ""}. You can&apos;t change answers after handing in.
          </p>
          {questions.length - answeredCount > 0 && (
            <p className="mt-2 text-sm">
              Not answered:{" "}
              {questions.map((x, i) => (!isAnswered(answers[x.id]) ? i + 1 : null)).filter(Boolean).join(", ")}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button type="button" onClick={() => handIn()} disabled={submitting} className="flex-1 sm:flex-none">
              {submitting && <Loader2 className="animate-spin" aria-hidden />} Yes, hand in my paper
            </Button>
            <Button type="button" variant="outline" onClick={() => setReviewing(false)} disabled={submitting} className="flex-1 sm:flex-none">
              Keep working
            </Button>
          </div>
        </section>
      )}

      {/* Navigator */}
      <nav aria-label="Questions" className="mb-4">
        <ol className="grid grid-cols-[repeat(auto-fill,minmax(2.5rem,1fr))] gap-1.5">
          {questions.map((x, i) => {
            const l = answers[x.id];
            return (
              <li key={x.id}>
                <button
                  type="button"
                  onClick={() => go(i)}
                  aria-current={i === index ? "step" : undefined}
                  aria-label={`Question ${i + 1}${isAnswered(l) ? ", answered" : ", not answered"}${l.flagged ? ", flagged for review" : ""}`}
                  className={cn(
                    "relative grid size-10 w-full place-items-center rounded-xl text-sm font-semibold ring-1 transition",
                    isAnswered(l) ? "bg-primary/10 text-primary ring-primary/30" : "bg-white ring-slate-900/10 hover:bg-slate-50",
                    i === index && "ring-2 ring-primary",
                  )}
                >
                  {i + 1}
                  {l.flagged && <Flag className="absolute -top-1 -right-1 size-3.5 fill-warning text-warning" aria-hidden />}
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Question */}
      <section aria-labelledby="q-heading" className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:p-7">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 id="q-heading" ref={headingRef} tabIndex={-1} className="mr-auto text-sm font-semibold text-muted-foreground outline-none">
            Question {index + 1} of {questions.length}
            <span className="font-normal"> · {q.subjectName} · {q.marks} mark{q.marks === 1 ? "" : "s"}</span>
          </h2>
          <Button
            type="button"
            size="sm"
            variant={local.flagged ? "secondary" : "ghost"}
            aria-pressed={local.flagged}
            onClick={() => update({ flagged: !local.flagged })}
            className={cn(local.flagged && "text-[#b45309]")}
          >
            <Flag className={cn(local.flagged && "fill-warning text-warning")} aria-hidden /> {local.flagged ? "Flagged" : "Mark for review"}
          </Button>
        </div>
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
            <fieldset disabled={submitting}>
              <legend className="sr-only">Choose an answer</legend>
              <div className={cn("grid gap-2.5", q.type === "true_false" ? "grid-cols-2" : "sm:grid-cols-2")}>
                {q.options.map((o, i) => {
                  const selected = local.optionId === o.id;
                  return (
                    <label
                      key={o.id}
                      className={cn(
                        "flex min-h-14 cursor-pointer items-center gap-3 rounded-xl px-4 py-3 text-base ring-1 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
                        selected ? "bg-primary/10 ring-2 ring-primary" : "bg-white ring-slate-900/15 hover:bg-slate-50",
                      )}
                    >
                      <input type="radio" name={`q-${q.id}`} value={o.id} checked={selected} onChange={() => update({ optionId: o.id, text: "" })} className="sr-only" />
                      <span aria-hidden className={cn("grid size-8 shrink-0 place-items-center rounded-lg text-sm font-bold", selected ? "bg-primary text-white" : "bg-muted text-muted-foreground")}>
                        {LETTERS[i]}
                      </span>
                      <span className="min-w-0 flex-1 break-words">{o.body}</span>
                    </label>
                  );
                })}
              </div>
              {local.optionId && (
                <Button type="button" variant="link" size="sm" className="mt-2 px-0" onClick={() => update({ optionId: null })}>
                  Clear my answer
                </Button>
              )}
            </fieldset>
          ) : (
            <div className="space-y-2">
              <label htmlFor={`a-${q.id}`} className="text-sm font-semibold">
                {q.type === "numerical" ? "Type your answer as a number" : q.type === "sequence" ? "Type the sequence, separated by commas" : "Type your answer"}
              </label>
              <Input
                id={`a-${q.id}`}
                value={local.text}
                onChange={(e) => update({ text: e.target.value }, true)}
                onBlur={() => {
                  if (textTimer.current) {
                    clearTimeout(textTimer.current);
                    textTimer.current = null;
                    persist(q.id, answers[q.id]);
                  }
                }}
                disabled={submitting}
                inputMode={q.type === "numerical" ? "decimal" : "text"}
                autoComplete="off"
                spellCheck={false}
                maxLength={200}
                className="h-14 text-lg"
              />
            </div>
          )}
        </div>

        <div className="mt-6 flex items-center gap-3">
          <Button type="button" variant="ghost" disabled={index === 0} onClick={() => go(index - 1)}>
            <ArrowLeft aria-hidden /> Previous
          </Button>
          <div className="ml-auto">
            {index < questions.length - 1 ? (
              <Button type="button" size="lg" className="h-12 text-base sm:px-8" onClick={() => go(index + 1)}>
                Next <ArrowRight aria-hidden />
              </Button>
            ) : (
              <Button type="button" size="lg" className="h-12 text-base sm:px-8" onClick={() => setReviewing(true)}>
                <Send aria-hidden /> Hand in
              </Button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
