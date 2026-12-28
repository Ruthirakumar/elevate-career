"use client";

import { useActionState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import type { FormState } from "@/lib/validations/auth";
import type { MockStatus } from "@/services/mocks/types";
import { deleteMock, setMockStatus } from "../actions";

export function StatusActions({ id, status, questionCount, sittings }: { id: string; status: MockStatus; questionCount: number; sittings: number }) {
  const [state, action] = useActionState<FormState, FormData>(async (prev, fd) => {
    const r = await setMockStatus(prev, fd);
    if (r.ok && r.message) toast.success(r.message);
    return r;
  }, {});
  return (
    <div className="space-y-3">
      {state.message && !state.ok && <FormMessage>{state.message}</FormMessage>}
      <form action={action} className="flex flex-wrap gap-2">
        <input type="hidden" name="id" value={id} />
        {status === "draft" && (
          <SubmitButton name="to" value="published" pendingText="Publishing…" disabled={!questionCount} className="flex-1 sm:flex-none">
            Publish
          </SubmitButton>
        )}
        {status === "published" && (
          <SubmitButton name="to" value="draft" variant="outline" pendingText="Moving…" className="flex-1 sm:flex-none">
            Back to draft to edit
          </SubmitButton>
        )}
        {status !== "archived" ? (
          <SubmitButton name="to" value="archived" variant="outline" pendingText="Archiving…" className="flex-1 sm:flex-none">
            Archive
          </SubmitButton>
        ) : (
          <SubmitButton name="to" value="draft" variant="outline" pendingText="Restoring…" className="flex-1 sm:flex-none">
            Restore to draft
          </SubmitButton>
        )}
      </form>
      {status === "draft" && sittings === 0 && (
        <form action={deleteMock} onSubmit={(e) => { if (!confirm("Delete this mock? This can't be undone.")) e.preventDefault(); }}>
          <input type="hidden" name="id" value={id} />
          <Button type="submit" variant="ghost" size="sm" className="-ml-2 text-destructive hover:text-destructive">Delete mock</Button>
        </form>
      )}
      <p className="text-xs text-muted-foreground">
        {status === "draft" && (questionCount ? "Students can't see drafts. Publish when the paper is ready." : "Add at least one question before publishing.")}
        {status === "published" && "Students can sit this mock. Move it back to draft to change its questions; sittings already started keep their paper."}
        {status === "archived" && "Hidden from students. Results already earned are kept."}
      </p>
    </div>
  );
}
