"use client";

import { useActionState } from "react";
import { RotateCcw } from "lucide-react";
import { FormMessage } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import type { FormState } from "@/lib/validations/auth";
import { retryIncorrectAction } from "../../actions";

export function RetryButton({ attemptId, count }: { attemptId: string; count: number }) {
  const [state, action] = useActionState<FormState, FormData>(retryIncorrectAction, {});
  return (
    <form action={action} className="contents">
      <input type="hidden" name="attemptId" value={attemptId} />
      <SubmitButton size="lg" className="h-12 w-full text-base sm:w-auto" pendingText="Getting them ready…">
        <RotateCcw aria-hidden /> Try the {count} I missed again
      </SubmitButton>
      {state.message && <div className="w-full"><FormMessage>{state.message}</FormMessage></div>}
    </form>
  );
}
