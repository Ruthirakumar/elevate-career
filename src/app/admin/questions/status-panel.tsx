"use client";

import { useActionState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormMessage } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import type { FormState } from "@/lib/validations/auth";
import { STATUS_BADGE, STATUS_LABEL, TRANSITIONS, transitionLabel, type QuestionStatus } from "@/services/questions/types";
import { changeQuestionStatus, deleteQuestion } from "./actions";

const PRIMARY: QuestionStatus[] = ["approved", "published", "pending_review"];

export function StatusPanel({ id, status, blockingCount }: { id: string; status: QuestionStatus; blockingCount: number }) {
  const [state, action] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await changeQuestionStatus(prev, formData);
    if (result.ok && result.message) toast.success(result.message);
    return result;
  }, {});

  // AI-validated questions can be approved straight away; the server records the review step.
  const targets: QuestionStatus[] = status === "ai_validated" ? ["approved", ...TRANSITIONS.ai_validated] : TRANSITIONS[status];
  const needsComplete = (to: QuestionStatus) => to === "approved" || to === "published";

  return (
    <section aria-labelledby="review-heading" className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 id="review-heading" className="font-semibold">
          Review
        </h2>
        <Badge variant={STATUS_BADGE[status]}>{STATUS_LABEL[status]}</Badge>
      </div>

      <form action={action} className="space-y-3">
        <input type="hidden" name="id" value={id} />
        <div className="space-y-1.5">
          <Label htmlFor="reviewNote">Note (required when rejecting)</Label>
          <Textarea id="reviewNote" name="note" rows={2} maxLength={500} placeholder="e.g. Option C is also arguably correct." />
        </div>
        {state.message && !state.ok && <FormMessage>{state.message}</FormMessage>}
        <div className="flex flex-wrap gap-2">
          {(status === "pending_review" || status === "ai_validated") && (
            <SubmitButton name="to" value="approve_publish" pendingText="Publishing…" disabled={blockingCount > 0}>
              Approve and publish
            </SubmitButton>
          )}
          {targets.map((to) => (
            <SubmitButton
              key={to}
              name="to"
              value={to}
              variant={to === "rejected" ? "destructive" : PRIMARY.includes(to) && status !== "pending_review" && status !== "ai_validated" ? "default" : "outline"}
              pendingText="Saving…"
              disabled={needsComplete(to) && blockingCount > 0}
            >
              {transitionLabel(status, to)}
            </SubmitButton>
          ))}
        </div>
        {blockingCount > 0 && targets.some(needsComplete) && (
          <p className="text-xs text-muted-foreground">Fix the problems listed under Checks before approving.</p>
        )}
      </form>

      {status === "draft" && (
        <form
          action={deleteQuestion}
          className="mt-4 border-t pt-4"
          onSubmit={(e) => {
            if (!confirm("Delete this draft question? This can't be undone.")) e.preventDefault();
          }}
        >
          <input type="hidden" name="id" value={id} />
          <Button type="submit" variant="ghost" size="sm" className="-ml-2 text-destructive hover:text-destructive">
            <Trash2 aria-hidden /> Delete draft
          </Button>
        </form>
      )}
    </section>
  );
}
