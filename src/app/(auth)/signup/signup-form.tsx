"use client";

import { useActionState } from "react";
import { MailCheck } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import type { FormState } from "@/lib/validations/auth";
import { signUpParent } from "../actions";

export function SignupForm() {
  const [state, action] = useActionState<FormState, FormData>(signUpParent, {});

  if (state.ok) {
    return (
      <div className="space-y-3 rounded-2xl bg-success/10 p-6 text-center" role="status">
        <MailCheck className="mx-auto size-10 text-success" aria-hidden />
        <p className="font-semibold">Check your email</p>
        <p className="text-sm text-muted-foreground">
          We&apos;ve sent a confirmation link to <strong className="text-foreground">{state.message}</strong>.
          Open it on this device to finish creating your account.
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-4" noValidate>
      {state.message && <FormMessage>{state.message}</FormMessage>}
      <FormField
        id="displayName"
        label="Your first name"
        autoComplete="given-name"
        required
        defaultValue={state.values?.displayName}
        error={state.fieldErrors?.displayName}
      />
      <FormField
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        error={state.fieldErrors?.email}
      />
      <FormField
        id="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        required
        hint="At least 8 characters."
        error={state.fieldErrors?.password}
      />
      <div className="space-y-1.5">
        <div className="flex items-start gap-3 rounded-xl bg-muted/60 p-3">
          <Checkbox id="consent" name="consent" className="mt-0.5" aria-describedby="consent-error" />
          <Label htmlFor="consent" className="text-sm leading-snug font-normal text-muted-foreground">
            I&apos;m a parent or guardian aged 18 or over, and I&apos;ll manage my children&apos;s accounts.
          </Label>
        </div>
        {state.fieldErrors?.consent?.length ? (
          <p id="consent-error" className="text-xs font-medium text-destructive">
            {state.fieldErrors.consent[0]}
          </p>
        ) : null}
      </div>
      <SubmitButton size="lg" className="w-full" pendingText="Creating your account…">
        Create account
      </SubmitButton>
    </form>
  );
}
