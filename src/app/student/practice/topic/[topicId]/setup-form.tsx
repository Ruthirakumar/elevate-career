"use client";

import { useActionState, useState } from "react";
import { Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { FormMessage } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useKeepValues } from "@/components/forms/use-keep-values";
import type { FormState } from "@/lib/validations/auth";
import { DIFFICULTIES, DIFFICULTY_LABEL, type Difficulty } from "@/services/questions/types";
import { PRACTICE_COUNTS, TIME_LIMITS } from "@/services/quizzes/types";
import { startPracticeAction } from "../../actions";

const SELECT_CLS =
  "h-12 w-full rounded-xl border border-input bg-white px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

function Choice({ name, value, checked, onChange, disabled, children }: {
  name: string; value: string; checked: boolean; onChange: () => void; disabled?: boolean; children: React.ReactNode;
}) {
  return (
    <label
      className={cn(
        "flex min-h-12 cursor-pointer flex-col justify-center rounded-xl px-4 py-2 text-sm ring-1 transition",
        checked ? "bg-primary/10 font-semibold text-primary ring-2 ring-primary" : "bg-white ring-slate-900/10 hover:bg-slate-50",
        disabled && "cursor-not-allowed opacity-50",
      )}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={onChange} disabled={disabled} className="sr-only" />
      {children}
    </label>
  );
}

export function SetupForm({
  topicId,
  subtopics,
  total,
  byDifficulty,
}: {
  topicId: string;
  subtopics: { id: string; name: string }[];
  total: number;
  byDifficulty: Partial<Record<Difficulty, number>>;
}) {
  const [state, action, isPending] = useActionState<FormState, FormData>(startPracticeAction, {});
  const keep = useKeepValues(action, isPending);
  const [difficulty, setDifficulty] = useState<"" | Difficulty>("");
  // Must be one of PRACTICE_COUNTS, or no choice is ticked and the form sends no count:
  // 10 when the topic can fill it, otherwise the smallest option.
  const [count, setCount] = useState(String(total >= 10 ? 10 : PRACTICE_COUNTS[0]));
  const available = difficulty ? (byDifficulty[difficulty] ?? 0) : total;

  return (
    <form onSubmit={keep.onSubmit} className="space-y-6">
      <input type="hidden" name="topicId" value={topicId} />
      {state.message && <FormMessage>{state.message}</FormMessage>}

      <fieldset>
        <legend className="mb-2 font-semibold">How hard?</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Choice name="difficulty" value="" checked={difficulty === ""} onChange={() => setDifficulty("")}>
            Mixed <span className="text-xs font-normal text-muted-foreground">{total} questions</span>
          </Choice>
          {DIFFICULTIES.map((d) => (
            <Choice key={d} name="difficulty" value={d} checked={difficulty === d} onChange={() => setDifficulty(d)} disabled={!byDifficulty[d]}>
              {DIFFICULTY_LABEL[d]} <span className="text-xs font-normal text-muted-foreground">{byDifficulty[d] ?? 0} questions</span>
            </Choice>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-2 font-semibold">How many questions?</legend>
        <div className="grid grid-cols-4 gap-2">
          {PRACTICE_COUNTS.map((n) => (
            <Choice key={n} name="count" value={String(n)} checked={count === String(n)} onChange={() => setCount(String(n))}>
              <span className="text-center text-base">{n}</span>
            </Choice>
          ))}
        </div>
        {Number(count) > available && (
          <p className="mt-2 text-sm text-muted-foreground">There are {available} questions at this level, so you&apos;ll get all of them.</p>
        )}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        {subtopics.length > 0 && (
          <div className="space-y-1.5">
            <label htmlFor="subtopicId" className="font-semibold">Focus on</label>
            <select id="subtopicId" name="subtopicId" defaultValue="" className={SELECT_CLS}>
              <option value="">The whole topic</option>
              {subtopics.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        )}
        <div className="space-y-1.5">
          <label htmlFor="timeLimitSeconds" className="font-semibold">Timer</label>
          <select id="timeLimitSeconds" name="timeLimitSeconds" defaultValue="" className={SELECT_CLS}>
            {TIME_LIMITS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
      </div>

      <SubmitButton status={keep.status} size="lg" className="h-12 w-full text-base sm:w-auto sm:px-8" pendingText="Getting your questions…">
        <Play aria-hidden /> Start practice
      </SubmitButton>
    </form>
  );
}
