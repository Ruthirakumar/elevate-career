"use client";

import { useActionState, useMemo, useState } from "react";
import { AlertTriangle, CircleAlert, CircleCheck, Eye, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormMessage } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { QuestionPreview } from "@/components/quiz/question-preview";
import type { FormState } from "@/lib/validations/auth";
import { checkQuestion } from "@/services/questions/checks";
import {
  DIFFICULTIES,
  DIFFICULTY_LABEL,
  OPTION_TYPES,
  QUESTION_TYPES,
  TYPE_LABEL,
  type QuestionDraft,
  type QuestionOption,
  type QuestionStatus,
  type QuestionType,
  type Taxonomy,
} from "@/services/questions/types";
import { saveQuestion } from "./actions";

const SELECT_CLS =
  "h-11 w-full rounded-xl border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";
const LETTERS = "ABCDEF";
const TRUE_FALSE: QuestionOption[] = [
  { body: "True", isCorrect: true },
  { body: "False", isCorrect: false },
];

function FieldError({ id, messages }: { id: string; messages?: string[] }) {
  if (!messages?.length) return null;
  return (
    <p id={id} className="text-xs font-medium text-destructive">
      {messages[0]}
    </p>
  );
}

export function QuestionEditor({
  initial,
  taxonomy,
  status,
}: {
  initial: QuestionDraft;
  taxonomy: Taxonomy;
  status?: QuestionStatus;
}) {
  const subjectOfTopic = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of taxonomy) for (const t of s.topics) m.set(t.id, s.id);
    return m;
  }, [taxonomy]);

  const [subjectId, setSubjectId] = useState(subjectOfTopic.get(initial.topicId) ?? taxonomy[0]?.id ?? "");
  const [topicId, setTopicId] = useState(initial.topicId);
  const [subtopicId, setSubtopicId] = useState(initial.subtopicId ?? "");
  const [type, setType] = useState<QuestionType>(initial.type);
  const [difficulty, setDifficulty] = useState(initial.difficulty);
  const [stem, setStem] = useState(initial.stem);
  const [diagramSvg, setDiagramSvg] = useState(initial.diagramSvg ?? "");
  const [options, setOptions] = useState<QuestionOption[]>(
    initial.options.length ? initial.options : initial.type === "true_false" ? TRUE_FALSE : [
      { body: "", isCorrect: true },
      { body: "", isCorrect: false },
      { body: "", isCorrect: false },
      { body: "", isCorrect: false },
    ],
  );
  const [answers, setAnswers] = useState(initial.acceptedAnswers.join("\n"));
  const [explanation, setExplanation] = useState(initial.explanation);
  const [marks, setMarks] = useState(String(initial.marks));
  const [seconds, setSeconds] = useState(String(initial.estimatedSeconds));
  const [yearGroup, setYearGroup] = useState(initial.yearGroup ? String(initial.yearGroup) : "");
  const [objective, setObjective] = useState(initial.learningObjective ?? "");
  const [tags, setTags] = useState(initial.tags.join(", "));

  const [state, action] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await saveQuestion(prev, formData);
    if (result.ok && result.message) toast.success(result.message);
    return result;
  }, {});
  const errors = state.ok ? undefined : state.fieldErrors;

  const usesOptions = OPTION_TYPES.has(type);
  const topics = taxonomy.find((s) => s.id === subjectId)?.topics ?? [];
  const subtopics = topics.find((t) => t.id === topicId)?.subtopics ?? [];

  const payload: QuestionDraft = {
    id: initial.id,
    topicId,
    subtopicId: subtopicId || null,
    type,
    difficulty,
    stem,
    diagramSvg: type === "visual" ? diagramSvg : null,
    acceptedAnswers: usesOptions ? [] : answers.split("\n").map((a) => a.trim()).filter(Boolean),
    explanation,
    marks: Number(marks) || 0,
    estimatedSeconds: Number(seconds) || 0,
    learningObjective: objective || null,
    yearGroup: yearGroup ? Number(yearGroup) : null,
    options: usesOptions ? options : [],
    tags: tags.split(",").map((t) => t.trim().toLowerCase()).filter(Boolean),
  };
  const checks = checkQuestion(payload);
  const live = status === "approved" || status === "published";
  const canSubmit = !status || status === "draft" || status === "ai_validated";

  function changeType(next: QuestionType) {
    if (next === "true_false") setOptions(TRUE_FALSE);
    else if (type === "true_false" && OPTION_TYPES.has(next)) {
      setOptions([0, 1, 2, 3].map((i) => ({ body: "", isCorrect: i === 0 })));
    }
    setType(next);
  }
  const updateOption = (i: number, patch: Partial<QuestionOption>) =>
    setOptions((os) => os.map((o, j) => (j === i ? { ...o, ...patch } : patch.isCorrect ? { ...o, isCorrect: false } : o)));
  const removeOption = (i: number) => setOptions((os) => os.filter((_, j) => j !== i));
  const addOption = () => setOptions((os) => [...os, { body: "", isCorrect: false }]);

  return (
    <form action={action} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)]">
      <input type="hidden" name="payload" value={JSON.stringify(payload)} />

      <div className="space-y-6">
        {state.message && !state.ok && <FormMessage>{state.message}</FormMessage>}

        <section className="grid gap-4 rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:grid-cols-3" aria-label="Where this question belongs">
          <div className="space-y-1.5">
            <Label htmlFor="subjectId">Subject</Label>
            <select
              id="subjectId"
              className={SELECT_CLS}
              value={subjectId}
              onChange={(e) => {
                setSubjectId(e.target.value);
                setTopicId("");
                setSubtopicId("");
              }}
            >
              {taxonomy.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="topicId">Topic</Label>
            <select
              id="topicId"
              className={SELECT_CLS}
              value={topicId}
              aria-invalid={!!errors?.topicId}
              aria-describedby="topicId-error"
              onChange={(e) => {
                setTopicId(e.target.value);
                setSubtopicId("");
              }}
            >
              <option value="">Choose a topic…</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <FieldError id="topicId-error" messages={errors?.topicId} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="subtopicId">Subtopic (optional)</Label>
            <select id="subtopicId" className={SELECT_CLS} value={subtopicId} onChange={(e) => setSubtopicId(e.target.value)} disabled={!subtopics.length}>
              <option value="">{subtopics.length ? "None" : "No subtopics"}</option>
              {subtopics.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="type">Question type</Label>
            <select id="type" className={SELECT_CLS} value={type} onChange={(e) => changeType(e.target.value as QuestionType)}>
              {QUESTION_TYPES.map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABEL[t]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="difficulty">Difficulty</Label>
            <select id="difficulty" className={SELECT_CLS} value={difficulty} onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}>
              {DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {DIFFICULTY_LABEL[d]}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="yearGroup">Target year (age)</Label>
            <select id="yearGroup" className={SELECT_CLS} value={yearGroup} onChange={(e) => setYearGroup(e.target.value)}>
              <option value="">Any</option>
              {[3, 4, 5, 6].map((y) => (
                <option key={y} value={y}>
                  Year {y} (age {y + 4}–{y + 5})
                </option>
              ))}
            </select>
          </div>
        </section>

        <section className="space-y-4 rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5" aria-label="Question">
          <div className="space-y-1.5">
            <Label htmlFor="stem">Question</Label>
            <Textarea
              id="stem"
              value={stem}
              onChange={(e) => setStem(e.target.value)}
              rows={4}
              maxLength={2000}
              placeholder="e.g. Which fraction is equivalent to 3/4?"
              aria-invalid={!!errors?.stem}
              aria-describedby="stem-error stem-hint"
            />
            <p id="stem-hint" className="text-xs text-muted-foreground">
              Markdown works: **bold**, lists and tables. Images and HTML aren&apos;t shown.
            </p>
            <FieldError id="stem-error" messages={errors?.stem} />
          </div>

          {type === "visual" && (
            <div className="space-y-1.5">
              <Label htmlFor="diagramSvg">Diagram (SVG markup)</Label>
              <Textarea
                id="diagramSvg"
                value={diagramSvg}
                onChange={(e) => setDiagramSvg(e.target.value)}
                rows={5}
                className="font-mono text-xs"
                placeholder={'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100">…</svg>'}
                aria-invalid={!!errors?.diagramSvg}
                aria-describedby="diagramSvg-error"
              />
              <FieldError id="diagramSvg-error" messages={errors?.diagramSvg} />
            </div>
          )}

          {usesOptions ? (
            <fieldset className="space-y-2">
              <legend className="mb-1.5 text-sm font-medium">Answer options · choose the correct one</legend>
              {options.map((o, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="correct-choice"
                    checked={o.isCorrect}
                    onChange={() => updateOption(i, { isCorrect: true })}
                    aria-label={`Mark option ${LETTERS[i]} correct`}
                    className="size-4 accent-[#16a34a]"
                  />
                  <span className="w-5 text-center text-xs font-bold text-muted-foreground" aria-hidden>
                    {LETTERS[i]}
                  </span>
                  <Input
                    value={o.body}
                    onChange={(e) => updateOption(i, { body: e.target.value })}
                    aria-label={`Option ${LETTERS[i]}`}
                    maxLength={300}
                    readOnly={type === "true_false"}
                    className="h-10"
                  />
                  {type !== "true_false" && (
                    <Button type="button" variant="ghost" size="icon" onClick={() => removeOption(i)} disabled={options.length <= 2} aria-label={`Remove option ${LETTERS[i]}`}>
                      <X aria-hidden />
                    </Button>
                  )}
                </div>
              ))}
              {type !== "true_false" && options.length < 6 && (
                <Button type="button" variant="outline" size="sm" onClick={addOption}>
                  <Plus aria-hidden /> Add option
                </Button>
              )}
              <FieldError id="options-error" messages={errors?.options} />
            </fieldset>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="acceptedAnswers">Correct answer{type === "numerical" ? " (a number)" : ""}</Label>
              <Textarea
                id="acceptedAnswers"
                value={answers}
                onChange={(e) => setAnswers(e.target.value)}
                rows={3}
                placeholder={type === "numerical" ? "30" : type === "sequence" ? "2, 4, 8, 16" : "photosynthesis"}
                aria-describedby="acceptedAnswers-hint acceptedAnswers-error"
                aria-invalid={!!errors?.acceptedAnswers}
              />
              <p id="acceptedAnswers-hint" className="text-xs text-muted-foreground">
                One accepted answer per line. The first is shown to students as the answer.
              </p>
              <FieldError id="acceptedAnswers-error" messages={errors?.acceptedAnswers} />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="explanation">Explanation</Label>
            <Textarea
              id="explanation"
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              rows={4}
              maxLength={4000}
              placeholder="Explain step by step why the answer is correct."
              aria-invalid={!!errors?.explanation}
              aria-describedby="explanation-error"
            />
            <FieldError id="explanation-error" messages={errors?.explanation} />
          </div>
        </section>

        <section className="grid gap-4 rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:grid-cols-2" aria-label="Details">
          <div className="space-y-1.5">
            <Label htmlFor="marks">Marks</Label>
            <Input id="marks" type="number" min={1} max={10} value={marks} onChange={(e) => setMarks(e.target.value)} aria-invalid={!!errors?.marks} aria-describedby="marks-error" />
            <FieldError id="marks-error" messages={errors?.marks} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="estimatedSeconds">Estimated time (seconds)</Label>
            <Input
              id="estimatedSeconds"
              type="number"
              min={10}
              max={900}
              step={5}
              value={seconds}
              onChange={(e) => setSeconds(e.target.value)}
              aria-invalid={!!errors?.estimatedSeconds}
              aria-describedby="estimatedSeconds-error"
            />
            <FieldError id="estimatedSeconds-error" messages={errors?.estimatedSeconds} />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="learningObjective">Learning objective (optional)</Label>
            <Input id="learningObjective" value={objective} onChange={(e) => setObjective(e.target.value)} maxLength={200} placeholder="e.g. Recognise equivalent fractions" />
          </div>
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="tags">Tags (optional, comma-separated)</Label>
            <Input id="tags" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="e.g. equivalence, word-problems" aria-invalid={!!errors?.tags} aria-describedby="tags-error" />
            <FieldError id="tags-error" messages={errors?.tags} />
          </div>
        </section>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
        <div className="flex flex-wrap gap-2">
          {live ? (
            <SubmitButton name="intent" value="save" pendingText="Saving…" className="flex-1">
              Save changes
            </SubmitButton>
          ) : (
            <>
              <SubmitButton name="intent" value="save" variant="outline" pendingText="Saving…" className="flex-1">
                Save draft
              </SubmitButton>
              {canSubmit && (
                <SubmitButton name="intent" value="submit" pendingText="Submitting…" className="flex-1">
                  Save and submit for review
                </SubmitButton>
              )}
            </>
          )}
        </div>
        {live && (
          <p className="text-xs text-muted-foreground">
            This question is {status === "published" ? "live for students" : "approved"}. Saved changes apply straight away, and it must stay complete.
          </p>
        )}

        <section aria-label="Automatic checks" className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-slate-900/5">
          <h2 className="mb-2 text-sm font-semibold">Checks</h2>
          {checks.blocking.length === 0 && checks.warnings.length === 0 && (
            <p className="flex items-center gap-2 text-sm text-success">
              <CircleCheck className="size-4" aria-hidden /> Ready for review.
            </p>
          )}
          <ul className="space-y-1.5 text-sm">
            {checks.blocking.map((c, i) => (
              <li key={`b${i}`} className="flex gap-2 text-destructive">
                <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  <span className="sr-only">Must fix: </span>
                  {c.message}
                </span>
              </li>
            ))}
            {checks.warnings.map((c, i) => (
              <li key={`w${i}`} className="flex gap-2 text-[#b45309]">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  <span className="sr-only">Check: </span>
                  {c.message}
                </span>
              </li>
            ))}
          </ul>
          {checks.blocking.length > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">You can save a draft now; these must be fixed before approval.</p>
          )}
        </section>

        <section aria-label="Preview" className="rounded-2xl bg-slate-50 p-5 ring-1 ring-slate-900/5">
          <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
            <Eye className="size-4" aria-hidden /> Preview
          </p>
          <QuestionPreview question={payload} />
        </section>
      </aside>
    </form>
  );
}
