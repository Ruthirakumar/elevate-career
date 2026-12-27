"use client";

import { useActionState, useState } from "react";
import { KeyRound, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import type { FormState } from "@/lib/validations/auth";
import { removeChild, resetChildPassword } from "./actions";

export function ChildActions({ childId, name }: { childId: string; name: string }) {
  return (
    <>
      <ResetPasswordDialog childId={childId} name={name} />
      <RemoveChildDialog childId={childId} name={name} />
    </>
  );
}

function ResetPasswordDialog({ childId, name }: { childId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await resetChildPassword(prev, formData);
    if (result.ok) {
      toast.success(`${name}'s password has been changed.`);
      setOpen(false);
    }
    return result;
  }, {});

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">
          <KeyRound aria-hidden /> Reset password
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Reset {name}&apos;s password</DialogTitle>
          <DialogDescription>They&apos;ll use the new password next time they log in.</DialogDescription>
        </DialogHeader>
        <form action={action} className="space-y-4" noValidate>
          <input type="hidden" name="childId" value={childId} />
          {state.message && !state.ok && <FormMessage>{state.message}</FormMessage>}
          <FormField
            id={`new-password-${childId}`}
            name="password"
            label="New password"
            type="password"
            autoComplete="new-password"
            hint="At least 8 characters."
            error={state.ok ? undefined : state.fieldErrors?.password}
          />
          <DialogFooter>
            <SubmitButton pendingText="Saving…">Save password</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RemoveChildDialog({ childId, name }: { childId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await removeChild(prev, formData);
    if (result.ok) {
      toast.success(`${name}'s account has been removed.`);
      setOpen(false);
    }
    return result;
  }, {});

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-destructive hover:bg-destructive/10 hover:text-destructive">
          <Trash2 aria-hidden /> Remove
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Remove {name}&apos;s account?</DialogTitle>
          <DialogDescription>
            This permanently deletes their login and all their learning history. It can&apos;t be undone.
          </DialogDescription>
        </DialogHeader>
        <form action={action}>
          <input type="hidden" name="childId" value={childId} />
          {state.message && !state.ok && <FormMessage>{state.message}</FormMessage>}
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <SubmitButton variant="destructive" pendingText="Removing…">
              Remove account
            </SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
