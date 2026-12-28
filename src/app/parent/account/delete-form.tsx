"use client";

import { useActionState } from "react";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import type { FormState } from "@/lib/validations/auth";
import { deleteMyAccount } from "./actions";

export function DeleteAccountForm() {
  const [state, action] = useActionState<FormState, FormData>(deleteMyAccount, {});
  const e = state.ok ? undefined : state.fieldErrors;
  return (
    <form action={action} noValidate className="space-y-3">
      {state.message && !state.ok && <FormMessage>{state.message}</FormMessage>}
      <FormField id="confirm" label="Type DELETE to confirm" autoComplete="off" error={e?.confirm} className="max-w-xs" />
      <SubmitButton variant="destructive" pendingText="Deleting…">Delete my account and data</SubmitButton>
    </form>
  );
}
