"use client";

import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SubmitStatus } from "./use-keep-values";

export function SubmitButton({
  children,
  pendingText,
  status: statusProp,
  ...props
}: React.ComponentProps<typeof Button> & {
  pendingText?: string;
  /** From useKeepValues, for forms submitted without `action`, which useFormStatus can't see. */
  status?: SubmitStatus;
}) {
  const formStatus = useFormStatus();
  const { pending: formPending, data } = statusProp ?? formStatus;
  // With several named submit buttons, only the one that was clicked shows its pending label.
  const mine =
    typeof props.name === "string" && props.value !== undefined ? data?.get(props.name) === String(props.value) : true;
  const pending = formPending && mine;
  return (
    <Button type="submit" {...props} disabled={formPending || props.disabled} aria-busy={pending}>
      {pending && <Loader2 className="animate-spin" aria-hidden />}
      {pending ? (pendingText ?? children) : children}
    </Button>
  );
}
