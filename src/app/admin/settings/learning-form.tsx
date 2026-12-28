"use client";

import { useActionState } from "react";
import { toast } from "sonner";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useKeepValues } from "@/components/forms/use-keep-values";
import type { FormState } from "@/lib/validations/auth";
import type { LearningSettings } from "@/types/dashboard";
import { saveLearningSettings } from "./actions";

export function LearningForm({ settings }: { settings: LearningSettings }) {
  const [state, action, isPending] = useActionState<FormState, FormData>(async (prev, fd) => {
    const r = await saveLearningSettings(prev, fd);
    if (r.ok && r.message) toast.success(r.message);
    return r;
  }, {});
  const keep = useKeepValues(action, isPending);
  const e = state.ok ? undefined : state.fieldErrors;
  const n = { type: "number", inputMode: "numeric" as const };
  return (
    <form onSubmit={keep.onSubmit} noValidate className="space-y-5">
      {state.message && !state.ok && <FormMessage>{state.message}</FormMessage>}
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold">Weak topics (recommend more practice)</legend>
        <FormField id="weakThreshold" label="Accuracy below (%)" {...n} min={1} max={100} defaultValue={settings.weakThreshold} error={e?.weakThreshold} />
        <FormField id="weakMinAnswers" label="After at least (answers)" {...n} min={1} max={200} defaultValue={settings.weakMinAnswers} error={e?.weakMinAnswers} />
      </fieldset>
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold">Mastered topics</legend>
        <FormField id="masteryThreshold" label="Accuracy at least (%)" {...n} min={1} max={100} defaultValue={settings.masteryThreshold} error={e?.masteryThreshold} />
        <FormField id="masteryMinAnswers" label="After at least (answers)" {...n} min={1} max={500} defaultValue={settings.masteryMinAnswers} error={e?.masteryMinAnswers} />
      </fieldset>
      <fieldset className="grid gap-4 sm:grid-cols-2">
        <legend className="mb-2 text-sm font-semibold">Daily target</legend>
        <FormField
          id="dailyTarget"
          label="Activities per day"
          {...n}
          min={1}
          max={20}
          defaultValue={settings.dailyTarget}
          error={e?.dailyTarget}
          hint="Finished practice sessions, mock exams and ticked-off tasks."
        />
      </fieldset>
      <SubmitButton status={keep.status} pendingText="Saving…" className="w-full sm:w-auto">Save learning rules</SubmitButton>
    </form>
  );
}
