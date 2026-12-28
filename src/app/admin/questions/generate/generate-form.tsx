"use client";

import { useActionState, useState } from "react";
import { Info, Sparkles } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormMessage } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useKeepValues } from "@/components/forms/use-keep-values";
import type { FormState } from "@/lib/validations/auth";
import { estimateCost, formatUsd } from "@/services/ai/job-types";
import { DIFFICULTIES, DIFFICULTY_LABEL, QUESTION_TYPES, TYPE_LABEL, type Taxonomy } from "@/services/questions/types";
import { createQuestionJob } from "../../ai/actions";

const SELECT_CLS =
  "h-11 w-full rounded-xl border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

export type GenerateSettings = {
  generationEnabled: boolean;
  crossCheckEnabled: boolean;
  maxItemsPerJob: number;
  monthlyBudgetUsd: number;
  spentUsd: number;
  model: string;
  prices: { input: number; output: number };
};

function Err({ id, messages }: { id: string; messages?: string[] }) {
  return messages?.length ? (
    <p id={id} className="text-xs font-medium text-destructive">
      {messages[0]}
    </p>
  ) : null;
}

export function GenerateForm({ taxonomy, settings, initialTopicId }: { taxonomy: Taxonomy; settings: GenerateSettings; initialTopicId?: string }) {
  const subjectOf = (topicId?: string) => taxonomy.find((s) => s.topics.some((t) => t.id === topicId))?.id;
  const [subjectId, setSubjectId] = useState(subjectOf(initialTopicId) ?? taxonomy[0]?.id ?? "");
  const [topicId, setTopicId] = useState(initialTopicId ?? "");
  const [count, setCount] = useState("10");
  const [state, action, isPending] = useActionState<FormState, FormData>(createQuestionJob, {});
  const keep = useKeepValues(action, isPending);
  const errors = state.ok ? undefined : state.fieldErrors;

  const topics = taxonomy.find((s) => s.id === subjectId)?.topics ?? [];
  const subtopics = topics.find((t) => t.id === topicId)?.subtopics ?? [];
  const n = Math.max(0, Math.min(settings.maxItemsPerJob, Math.floor(Number(count) || 0)));
  const estimate = estimateCost("questions", n, settings);
  const left = Math.max(0, settings.monthlyBudgetUsd - settings.spentUsd);
  const overBudget = estimate > left;

  return (
    <form onSubmit={keep.onSubmit} noValidate className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-6">
        {state.message && !state.ok && <FormMessage>{state.message}</FormMessage>}

        <section aria-label="What to generate" className="grid gap-4 rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:grid-cols-2 xl:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="g-subject">Subject</Label>
            <select id="g-subject" className={SELECT_CLS} value={subjectId} onChange={(e) => { setSubjectId(e.target.value); setTopicId(""); }}>
              {taxonomy.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="topicId">Topic</Label>
            <select id="topicId" name="topicId" className={SELECT_CLS} value={topicId} onChange={(e) => setTopicId(e.target.value)} aria-invalid={!!errors?.topicId} aria-describedby="topicId-err">
              <option value="">Choose a topic…</option>
              {topics.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
            <Err id="topicId-err" messages={errors?.topicId} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="subtopicId">Subtopic (optional)</Label>
            <select id="subtopicId" name="subtopicId" className={SELECT_CLS} disabled={!subtopics.length} defaultValue="">
              <option value="">{subtopics.length ? "Whole topic" : "No subtopics"}</option>
              {subtopics.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="type">Question type</Label>
            <select id="type" name="type" className={SELECT_CLS} defaultValue="multiple_choice">
              {QUESTION_TYPES.map((t) => (
                <option key={t} value={t}>{TYPE_LABEL[t]}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="difficulty">Difficulty</Label>
            <select id="difficulty" name="difficulty" className={SELECT_CLS} defaultValue="intermediate">
              {DIFFICULTIES.map((d) => (
                <option key={d} value={d}>{DIFFICULTY_LABEL[d]}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="count">Number of questions</Label>
            <Input
              id="count"
              name="count"
              type="number"
              inputMode="numeric"
              min={1}
              max={settings.maxItemsPerJob}
              value={count}
              onChange={(e) => setCount(e.target.value)}
              aria-invalid={!!errors?.count}
              aria-describedby="count-hint count-err"
              className="h-11"
            />
            <p id="count-hint" className="text-xs text-muted-foreground">Up to {settings.maxItemsPerJob}; written 10 at a time.</p>
            <Err id="count-err" messages={errors?.count} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="marks">Marks each</Label>
            <select id="marks" name="marks" className={SELECT_CLS} defaultValue="1">
              {[1, 2, 3, 4, 5].map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="yearGroup">Target year (age)</Label>
            <select id="yearGroup" name="yearGroup" className={SELECT_CLS} defaultValue="">
              <option value="">Years 4–6 (any)</option>
              {[3, 4, 5, 6].map((y) => (
                <option key={y} value={y}>Year {y} (age {y + 4}–{y + 5})</option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="explanation">Explanations</Label>
            <select id="explanation" name="explanation" className={SELECT_CLS} defaultValue="detailed">
              <option value="detailed">Detailed, step by step</option>
              <option value="brief">Brief</option>
            </select>
          </div>
          <div className="space-y-1.5 sm:col-span-2 xl:col-span-3">
            <Label htmlFor="notes">Extra instructions (optional)</Label>
            <Textarea id="notes" name="notes" rows={3} maxLength={1000} placeholder="For example: focus on word problems about money" aria-invalid={!!errors?.notes} />
            <Err id="notes-err" messages={errors?.notes} />
          </div>
        </section>
      </div>

      <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start" aria-label="Cost and checks">
        <section className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5">
          <h2 className="text-sm font-semibold text-muted-foreground">Estimated cost</h2>
          <p className="mt-1 text-3xl font-bold tabular-nums">≈ {formatUsd(estimate)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {n} question{n === 1 ? "" : "s"} with {settings.model}
            {settings.crossCheckEnabled ? ", each checked independently" : ""}. Actual cost is shown as it runs.
          </p>
          <dl className="mt-4 space-y-1 border-t pt-3 text-sm">
            <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Spent this month</dt><dd className="tabular-nums">{formatUsd(settings.spentUsd)}</dd></div>
            <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Monthly budget</dt><dd className="tabular-nums">{formatUsd(settings.monthlyBudgetUsd)}</dd></div>
          </dl>
          {overBudget && (
            <p className="mt-3 rounded-lg bg-warning/10 p-2.5 text-xs text-[#b45309]">
              This may go over the budget left ({formatUsd(left)}). The job stops when the budget is reached and keeps what it made.
            </p>
          )}
        </section>
        <p className="flex gap-2 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          Every question is checked automatically, then waits in the review queue. Nothing is shown to students until you approve and publish it.
        </p>
        <SubmitButton status={keep.status} className="w-full" size="lg" pendingText="Starting…" disabled={!settings.generationEnabled}>
          <Sparkles aria-hidden /> Start generating
        </SubmitButton>
        {!settings.generationEnabled && <p className="text-xs text-destructive">AI generation is switched off in AI settings.</p>}
      </aside>
    </form>
  );
}
