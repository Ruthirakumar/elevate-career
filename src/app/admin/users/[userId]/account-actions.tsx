"use client";

import { useActionState, useState, useTransition } from "react";
import { Ban, RotateCcw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import type { FormState } from "@/lib/validations/auth";
import { deleteAccountAction, setSuspendedAction } from "../actions";

export function SuspendButton({ userId, suspended }: { userId: string; suspended: boolean }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() => {
        if (!suspended && !window.confirm("Suspend this account? They won't be able to sign in until you reactivate it.")) return;
        start(async () => {
          const r = await setSuspendedAction(userId, !suspended);
          if (r.ok) toast.success(r.message);
          else toast.error(r.message);
        });
      }}
    >
      {suspended ? <RotateCcw aria-hidden /> : <Ban aria-hidden />}
      {suspended ? "Reactivate" : "Suspend"}
    </Button>
  );
}

export function DeleteAccountDialog({ userId, name, consequence }: { userId: string; name: string; consequence: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<FormState, FormData>(deleteAccountAction, {});
  const e = state.ok ? undefined : state.fieldErrors;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="destructive"><Trash2 aria-hidden /> Delete account</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Delete {name}?</DialogTitle>
          <DialogDescription>{consequence} This can&apos;t be undone.</DialogDescription>
        </DialogHeader>
        <form action={action} noValidate className="space-y-4">
          <input type="hidden" name="userId" value={userId} />
          {state.message && !state.ok && <FormMessage>{state.message}</FormMessage>}
          <FormField id="confirm" label={`Type “${name}” to confirm`} autoComplete="off" error={e?.confirm} />
          <SubmitButton variant="destructive" pendingText="Deleting…" className="w-full">Delete permanently</SubmitButton>
        </form>
      </DialogContent>
    </Dialog>
  );
}
