"use client";

import { useActionState } from "react";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FormMessage } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useKeepValues } from "@/components/forms/use-keep-values";
import type { FormState } from "@/lib/validations/auth";
import { saveAiSettings } from "./actions";

export type SettingsView = {
  generationEnabled: boolean;
  crossCheckEnabled: boolean;
  monthlyBudgetUsd: number;
  maxItemsPerJob: number;
  model: string;
  prices: { input: number; output: number; cacheRead: number; cacheWrite: number };
  pricesCheckedOn: string;
};

function Field({ id, label, hint, error, ...props }: React.ComponentProps<typeof Input> & { id: string; label: string; hint?: string; error?: string[] }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} name={id} aria-invalid={!!error} aria-describedby={`${id}-help`} className="h-11" {...props} />
      <p id={`${id}-help`} className={error ? "text-xs font-medium text-destructive" : "text-xs text-muted-foreground"}>
        {error?.[0] ?? hint}
      </p>
    </div>
  );
}

function Toggle({ id, label, hint, defaultChecked }: { id: string; label: string; hint: string; defaultChecked: boolean }) {
  return (
    <label htmlFor={id} className="flex cursor-pointer items-start gap-3 rounded-xl p-3 ring-1 ring-slate-900/10 has-[:checked]:bg-primary/5 has-[:checked]:ring-primary/30">
      <input id={id} name={id} type="checkbox" defaultChecked={defaultChecked} className="mt-0.5 size-4 accent-[#2563eb]" />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
    </label>
  );
}

export function AiSettingsForm({ settings }: { settings: SettingsView }) {
  const [state, action, isPending] = useActionState<FormState, FormData>(async (prev, fd) => {
    const r = await saveAiSettings(prev, fd);
    if (r.ok && r.message) toast.success(r.message);
    return r;
  }, {});
  const keep = useKeepValues(action, isPending);
  const e = state.ok ? undefined : state.fieldErrors;

  return (
    <form onSubmit={keep.onSubmit} noValidate className="space-y-5">
      {state.message && !state.ok && <FormMessage>{state.message}</FormMessage>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Toggle id="generationEnabled" label="AI generation on" hint="Off stops new jobs and pauses running ones." defaultChecked={settings.generationEnabled} />
        <Toggle id="crossCheckEnabled" label="Independent answer check" hint="A second call answers each question without the key. Adds roughly 10–20% to the cost." defaultChecked={settings.crossCheckEnabled} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="monthlyBudgetUsd" label="Monthly budget (USD)" type="number" min={0} step="0.01" inputMode="decimal" defaultValue={settings.monthlyBudgetUsd} hint="Generation stops when this month's spend reaches it." error={e?.monthlyBudgetUsd} />
        <Field id="maxItemsPerJob" label="Most items per job" type="number" min={1} max={500} inputMode="numeric" defaultValue={settings.maxItemsPerJob} hint="Questions or lessons one job may ask for." error={e?.maxItemsPerJob} />
      </div>

      <fieldset className="space-y-4 rounded-xl p-4 ring-1 ring-slate-900/10">
        <legend className="px-1 text-sm font-semibold">Model and prices</legend>
        <p className="text-xs text-muted-foreground">
          Used to price every call. Check them against the{" "}
          <a href="https://platform.claude.com/docs/en/about-claude/pricing" target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline">
            official pricing page
          </a>{" "}
          when Anthropic changes prices.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="model" label="Model ID" defaultValue={settings.model} autoComplete="off" spellCheck={false} error={e?.model} hint="For example claude-opus-5-6." />
          <Field id="pricesCheckedOn" label="Prices checked on" type="date" defaultValue={settings.pricesCheckedOn} error={e?.pricesCheckedOn} />
        </div>
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Field id="inputUsdPerMtok" label="Input $/M tokens" type="number" min={0} step="0.0001" inputMode="decimal" defaultValue={settings.prices.input} error={e?.inputUsdPerMtok} />
          <Field id="outputUsdPerMtok" label="Output $/M tokens" type="number" min={0} step="0.0001" inputMode="decimal" defaultValue={settings.prices.output} error={e?.outputUsdPerMtok} />
          <Field id="cacheReadUsdPerMtok" label="Cache read $/M" type="number" min={0} step="0.0001" inputMode="decimal" defaultValue={settings.prices.cacheRead} error={e?.cacheReadUsdPerMtok} />
          <Field id="cacheWriteUsdPerMtok" label="Cache write $/M" type="number" min={0} step="0.0001" inputMode="decimal" defaultValue={settings.prices.cacheWrite} error={e?.cacheWriteUsdPerMtok} />
        </div>
      </fieldset>
      <SubmitButton status={keep.status} pendingText="Saving…" className="w-full sm:w-auto">Save settings</SubmitButton>
    </form>
  );
}
