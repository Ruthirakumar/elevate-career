"use client";

import { useActionState, useState } from "react";
import { toast } from "sonner";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useKeepValues } from "@/components/forms/use-keep-values";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { FormState } from "@/lib/validations/auth";
import type { PlannerOptions } from "@/services/study-planner";
import { ACTIVITY_LABEL, type StudyActivity, type StudyTask } from "@/types/dashboard";
import { saveTaskAction } from "./actions";

const SELECT_CLS =
  "h-11 w-full rounded-xl border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

const ACTIVITY_HINT: Record<StudyActivity, string> = {
  practice: "Answer questions on one topic. Progress fills in as they practise.",
  lesson: "Read a lesson. Your child ticks it off when done.",
  mock: "Sit a timed mock exam. Completes when the paper is handed in.",
  revision: "Anything else, such as revising notes or a past paper.",
};

function ErrorText({ id, msg }: { id: string; msg?: string[] }) {
  return msg?.length ? <p id={id} className="text-xs font-medium text-destructive">{msg[0]}</p> : null;
}

/** Add or edit one study task. */
export function TaskDialog({
  childId,
  childName,
  options,
  task,
  defaultDate,
  defaultTopicId,
  defaultOpen = false,
  trigger,
}: {
  childId: string;
  childName: string;
  options: PlannerOptions;
  task?: StudyTask;
  defaultDate: string;
  defaultTopicId?: string;
  defaultOpen?: boolean;
  trigger: React.ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  // A fresh form each time the dialog opens.
  const [round, setRound] = useState(0);

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setRound((r) => r + 1);
      }}
    >
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{task ? "Edit task" : "Add a task"}</DialogTitle>
          <DialogDescription>For {childName}. They&apos;ll see it on their home page.</DialogDescription>
        </DialogHeader>
        <TaskForm
          key={round}
          childId={childId}
          options={options}
          task={task}
          defaultDate={defaultDate}
          defaultTopicId={defaultTopicId}
          onSaved={() => setOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function TaskForm({
  childId,
  options,
  task,
  defaultDate,
  defaultTopicId,
  onSaved,
}: {
  childId: string;
  options: PlannerOptions;
  task?: StudyTask;
  defaultDate: string;
  defaultTopicId?: string;
  onSaved: () => void;
}) {
  const topicSubject = (topicId?: string | null) =>
    topicId ? options.subjects.find((s) => s.topics.some((t) => t.id === topicId))?.id : undefined;

  const [activity, setActivity] = useState<StudyActivity>(task?.activity ?? "practice");
  const [subjectId, setSubjectId] = useState<string>(
    topicSubject(task?.topicId ?? defaultTopicId) ?? options.subjects[0]?.id ?? "",
  );
  const [state, action, isPending] = useActionState<FormState, FormData>(async (prev, fd) => {
    const r = await saveTaskAction(prev, fd);
    if (r.ok) {
      toast.success(r.message ?? "Saved.");
      onSaved();
    }
    return r;
  }, {});
  const keep = useKeepValues(action, isPending);
  const e = state.ok ? undefined : state.fieldErrors;
  const subject = options.subjects.find((s) => s.id === subjectId);
  const topicIds = new Set(subject?.topics.map((t) => t.id));
  const lessons = options.lessons.filter((l) => topicIds.has(l.topicId));

  return (
    <form onSubmit={keep.onSubmit} noValidate className="space-y-4">
      <input type="hidden" name="studentId" value={childId} />
      {task && <input type="hidden" name="id" value={task.id} />}
      {state.message && !state.ok && <FormMessage>{state.message}</FormMessage>}

      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Activity</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {(Object.keys(ACTIVITY_LABEL) as StudyActivity[]).map((a) => (
            <label
              key={a}
              className="flex cursor-pointer items-center justify-center rounded-xl border px-2 py-2.5 text-sm font-medium has-checked:border-primary has-checked:bg-primary/5 has-checked:text-primary has-focus-visible:ring-3 has-focus-visible:ring-ring/50"
            >
              <input type="radio" name="activity" value={a} checked={activity === a} onChange={() => setActivity(a)} className="sr-only" />
              {ACTIVITY_LABEL[a]}
            </label>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{ACTIVITY_HINT[activity]}</p>
      </fieldset>

      {activity !== "mock" && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="subject">Subject</Label>
            <select id="subject" value={subjectId} onChange={(ev) => setSubjectId(ev.target.value)} className={SELECT_CLS}>
              {options.subjects.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          {activity === "lesson" ? (
            <div className="space-y-1.5">
              <Label htmlFor="lessonId">Lesson</Label>
              <select
                id="lessonId"
                name="lessonId"
                key={`l-${subjectId}`}
                defaultValue={task?.lessonId ?? ""}
                aria-invalid={!!e?.lessonId}
                aria-describedby="lessonId-error"
                className={SELECT_CLS}
              >
                <option value="">{lessons.length ? "Choose a lesson" : "No lessons in this subject yet"}</option>
                {lessons.map((l) => (
                  <option key={l.id} value={l.id}>{l.title}</option>
                ))}
              </select>
              <ErrorText id="lessonId-error" msg={e?.lessonId} />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="topicId">{activity === "revision" ? "Topic (optional)" : "Topic"}</Label>
              <select
                id="topicId"
                name="topicId"
                key={`t-${subjectId}`}
                defaultValue={(task?.topicId ?? defaultTopicId) && topicIds.has((task?.topicId ?? defaultTopicId)!) ? (task?.topicId ?? defaultTopicId)! : ""}
                aria-invalid={!!e?.topicId}
                aria-describedby="topicId-error"
                className={SELECT_CLS}
              >
                <option value="">{activity === "revision" ? "No particular topic" : "Choose a topic"}</option>
                {subject?.topics.map((t) => (
                  <option key={t.id} value={t.id}>{t.name}</option>
                ))}
              </select>
              <ErrorText id="topicId-error" msg={e?.topicId} />
            </div>
          )}
        </div>
      )}

      {activity === "mock" && (
        <div className="space-y-1.5">
          <Label htmlFor="mockExamId">Mock exam</Label>
          <select
            id="mockExamId"
            name="mockExamId"
            defaultValue={task?.mockExamId ?? ""}
            aria-invalid={!!e?.mockExamId}
            aria-describedby="mockExamId-error"
            className={SELECT_CLS}
          >
            <option value="">{options.mocks.length ? "Choose a mock exam" : "No mock exams published yet"}</option>
            {options.mocks.map((m) => (
              <option key={m.id} value={m.id}>{m.title} ({m.timeLimitMinutes} min)</option>
            ))}
          </select>
          <ErrorText id="mockExamId-error" msg={e?.mockExamId} />
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="dueDate" label="Due" type="date" defaultValue={task?.dueDate ?? defaultDate} error={e?.dueDate} required />
        {activity === "practice" && (
          <FormField
            id="targetQuestions"
            label="Questions to answer"
            type="number"
            inputMode="numeric"
            min={1}
            max={200}
            defaultValue={task?.targetQuestions ?? 10}
            error={e?.targetQuestions}
          />
        )}
      </div>

      <FormField
        id="title"
        label={activity === "revision" ? "What to do" : "Title (optional)"}
        defaultValue={task?.title ?? ""}
        placeholder={activity === "revision" ? "e.g. Revise times tables 6–9" : "Leave blank to name it automatically"}
        maxLength={120}
        error={e?.title}
      />
      <div className="space-y-1.5">
        <Label htmlFor="notes">Note for your child (optional)</Label>
        <Textarea id="notes" name="notes" rows={2} maxLength={500} defaultValue={task?.notes ?? ""} aria-invalid={!!e?.notes} />
        <ErrorText id="notes-error" msg={e?.notes} />
      </div>

      <SubmitButton status={keep.status} pendingText="Saving…" className="w-full sm:w-auto">{task ? "Save task" : "Add task"}</SubmitButton>
    </form>
  );
}
