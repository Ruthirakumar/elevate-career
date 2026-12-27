"use client";

import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { Label } from "@/components/ui/label";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import type { FormState } from "@/lib/validations/auth";
import { createChild } from "./actions";

export function AddChildForm() {
  const [state, action] = useActionState<FormState, FormData>(createChild, {});
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) {
      toast.success(state.message ?? "Account created");
      formRef.current?.reset();
    }
  }, [state]);

  const v = state.ok ? {} : (state.values ?? {});

  return (
    <form ref={formRef} action={action} className="mt-4 space-y-4" noValidate>
      {state.message && !state.ok && <FormMessage>{state.message}</FormMessage>}
      <FormField
        id="displayName"
        label="First name or nickname"
        hint="Shown on their dashboard. No surname needed."
        autoComplete="off"
        defaultValue={v.displayName}
        error={state.ok ? undefined : state.fieldErrors?.displayName}
      />
      <FormField
        id="username"
        label="Username"
        hint="3–20 letters, numbers or _. Avoid using their full name."
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        defaultValue={v.username}
        error={state.ok ? undefined : state.fieldErrors?.username}
      />
      <FormField
        id="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        hint="At least 8 characters. You can reset it any time."
        error={state.ok ? undefined : state.fieldErrors?.password}
      />
      <div className="space-y-1.5">
        <Label htmlFor="yearGroup">School year</Label>
        <select
          id="yearGroup"
          name="yearGroup"
          defaultValue={v.yearGroup ?? "5"}
          className="h-11 w-full rounded-xl border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {[3, 4, 5, 6].map((y) => (
            <option key={y} value={y}>
              Year {y}
            </option>
          ))}
        </select>
        {!state.ok && state.fieldErrors?.yearGroup && (
          <p className="text-xs font-medium text-destructive">{state.fieldErrors.yearGroup[0]}</p>
        )}
      </div>
      <FormField
        id="targetRegion"
        label="Target area or exam (optional)"
        hint="For example: Kent, Bucks, CSSE."
        autoComplete="off"
        defaultValue={v.targetRegion}
        error={state.ok ? undefined : state.fieldErrors?.targetRegion}
      />
      <SubmitButton className="w-full" size="lg" pendingText="Creating account…">
        Create account
      </SubmitButton>
    </form>
  );
}
