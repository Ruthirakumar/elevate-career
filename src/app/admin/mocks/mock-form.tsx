"use client";

import { useActionState } from "react";
import { toast } from "sonner";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useKeepValues } from "@/components/forms/use-keep-values";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/validations/auth";
import { createMock, updateMock } from "./actions";

const SELECT_CLS =
  "h-11 w-full rounded-xl border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const DEFAULT_INSTRUCTIONS =
  "Read each question carefully. You can move between questions, change your answers and mark questions to come back to. When the timer reaches zero your paper is handed in automatically.";

export function MockForm({
  mock,
}: {
  mock?: { id: string; title: string; instructions: string; timeLimitMinutes: number; yearGroup: number | null };
}) {
  const [state, action, isPending] = useActionState<FormState, FormData>(async (prev, fd) => {
    const r = await (mock ? updateMock : createMock)(prev, fd);
    if (r.ok && r.message) toast.success(r.message);
    return r;
  }, {});
  const keep = useKeepValues(action, isPending);
  const e = state.ok ? undefined : state.fieldErrors;
  return (
    <form onSubmit={keep.onSubmit} noValidate className="space-y-4">
      {mock && <input type="hidden" name="id" value={mock.id} />}
      {state.message && !state.ok && <FormMessage>{state.message}</FormMessage>}
      <FormField id="title" label="Title" defaultValue={mock?.title ?? ""} placeholder="e.g. 11+ Mixed Mock 1" error={e?.title} maxLength={120} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="timeLimitMinutes" label="Time limit (minutes)" type="number" min={5} max={180} inputMode="numeric" defaultValue={mock?.timeLimitMinutes ?? 50} error={e?.timeLimitMinutes} />
        <div className="space-y-1.5">
          <Label htmlFor="yearGroup">For</Label>
          <select id="yearGroup" name="yearGroup" defaultValue={mock?.yearGroup ?? ""} className={SELECT_CLS}>
            <option value="">Any year</option>
            {[3, 4, 5, 6].map((y) => <option key={y} value={y}>Year {y} and above</option>)}
          </select>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="instructions">Instructions shown before the exam</Label>
        <Textarea id="instructions" name="instructions" rows={4} maxLength={4000} defaultValue={mock?.instructions ?? DEFAULT_INSTRUCTIONS} aria-invalid={!!e?.instructions} />
        {e?.instructions && <p className="text-xs font-medium text-destructive">{e.instructions[0]}</p>}
      </div>
      <SubmitButton status={keep.status} pendingText="Saving…" className="w-full sm:w-auto">{mock ? "Save details" : "Create mock"}</SubmitButton>
    </form>
  );
}
