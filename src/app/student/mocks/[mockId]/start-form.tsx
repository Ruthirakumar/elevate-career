"use client";

import { useActionState } from "react";
import { Play } from "lucide-react";
import { FormMessage } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import type { FormState } from "@/lib/validations/auth";
import { startMockAction } from "../actions";

export function StartForm({ mockId }: { mockId: string }) {
  const [state, action] = useActionState<FormState, FormData>(startMockAction, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="mockId" value={mockId} />
      {state.message && <FormMessage>{state.message}</FormMessage>}
      <SubmitButton size="lg" className="h-12 w-full text-base sm:w-auto sm:px-8" pendingText="Getting your paper ready…">
        <Play aria-hidden /> Start the exam
      </SubmitButton>
    </form>
  );
}
