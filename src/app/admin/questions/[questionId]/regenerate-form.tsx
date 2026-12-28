"use client";

import { useActionState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Textarea } from "@/components/ui/textarea";
import { SubmitButton } from "@/components/forms/submit-button";
import { regenerateQuestionAction, type RegenerateState } from "../../ai/actions";

export function RegenerateForm({ id }: { id: string }) {
  const [state, action] = useActionState<RegenerateState, FormData>(async (prev, fd) => {
    const r = await regenerateQuestionAction(prev, fd);
    if (r.message) (r.ok ? toast.success : toast.error)(r.message);
    return r;
  }, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="id" value={id} />
      <label htmlFor="regen-reason" className="text-sm font-medium">Ask Claude for a replacement</label>
      <Textarea id="regen-reason" name="reason" maxLength={300} rows={2} placeholder="What should it fix? (optional)" />
      <p className="text-xs text-muted-foreground">The replacement is checked like any new question. This one is then archived (draft) or rejected.</p>
      <SubmitButton variant="outline" pendingText="Writing a replacement…" className="w-full sm:w-auto">
        <RefreshCw aria-hidden /> Regenerate
      </SubmitButton>
      {state.newId && (
        <p className="text-sm">
          <Link href={`/admin/questions/${state.newId}`} className="font-medium text-primary underline">Open the replacement</Link>
        </p>
      )}
    </form>
  );
}
