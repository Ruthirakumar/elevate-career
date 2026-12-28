"use client";

import { useTransition } from "react";
import { Check, Copy, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { copyPreviousWeekAction, deleteTaskAction, setTaskDoneByParentAction } from "./actions";

export function TaskDoneToggle({ childId, taskId, done, title }: { childId: string; taskId: string; done: boolean; title: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="icon"
      variant="ghost"
      disabled={pending}
      aria-label={done ? `Mark "${title}" as not done` : `Mark "${title}" as done`}
      title={done ? "Mark as not done" : "Mark as done"}
      onClick={() =>
        start(async () => {
          const r = await setTaskDoneByParentAction(childId, taskId, !done);
          if (!r.ok) toast.error(r.message ?? "Couldn't update the task.");
        })
      }
    >
      {done ? <Undo2 aria-hidden /> : <Check aria-hidden />}
    </Button>
  );
}

export function DeleteTaskButton({ childId, taskId, title }: { childId: string; taskId: string; title: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      size="icon"
      variant="ghost"
      disabled={pending}
      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
      aria-label={`Delete "${title}"`}
      title="Delete"
      onClick={() => {
        if (!window.confirm(`Delete "${title}"?`)) return;
        start(async () => {
          const r = await deleteTaskAction(childId, taskId);
          if (r.ok) toast.success("Task deleted.");
          else toast.error(r.message ?? "Couldn't delete the task.");
        });
      }}
    >
      <Trash2 aria-hidden />
    </Button>
  );
}

export function CopyWeekButton({ childId, weekStart }: { childId: string; weekStart: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await copyPreviousWeekAction(childId, weekStart);
          if (r.ok) toast.success(r.message);
          else toast.error(r.message);
        })
      }
    >
      <Copy aria-hidden /> {pending ? "Copying…" : "Copy last week"}
    </Button>
  );
}
