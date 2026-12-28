"use client";

import { useTransition } from "react";
import { Check, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { setTaskDoneAction } from "@/app/student/actions";

export function TaskDoneButton({ taskId, done, title }: { taskId: string; done: boolean; title: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="sm"
      variant={done ? "ghost" : "outline"}
      disabled={pending}
      aria-label={done ? `Mark "${title}" as not done` : `Mark "${title}" as done`}
      onClick={() =>
        start(async () => {
          const r = await setTaskDoneAction(taskId, !done);
          if (!r.ok) toast.error(r.message ?? "Couldn't update the task.");
          else if (!done) toast.success("Nice work! Task done.");
        })
      }
    >
      {done ? <Undo2 aria-hidden /> : <Check aria-hidden />}
      {done ? "Undo" : "Done"}
    </Button>
  );
}
