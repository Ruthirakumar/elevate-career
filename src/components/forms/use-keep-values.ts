"use client";

import { startTransition, useState } from "react";

export type SubmitStatus = { pending: boolean; data: FormData | null };

/**
 * Submits a form to a useActionState action without React's automatic form reset.
 *
 * With `<form action={…}>`, React resets every field once the action settles, even when it
 * returned validation errors: the person loses what they typed, and a controlled radio group
 * can drift from its state so the next submit sends the wrong value. Use
 * `<form onSubmit={keep.onSubmit}>` and `<SubmitButton status={keep.status}>` instead.
 */
export function useKeepValues(action: (formData: FormData) => void, pending: boolean) {
  const [data, setData] = useState<FormData | null>(null);
  const onSubmit = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    // Include the clicked button's name/value, as a normal submit would.
    const fd = new FormData(ev.currentTarget, (ev.nativeEvent as SubmitEvent).submitter);
    setData(fd);
    startTransition(() => action(fd));
  };
  const status: SubmitStatus = { pending, data: pending ? data : null };
  return { onSubmit, status };
}
