"use client";

import { useActionState, useState } from "react";
import { Eye, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormField, FormMessage } from "@/components/forms/form-field";
import { SubmitButton } from "@/components/forms/submit-button";
import { useKeepValues } from "@/components/forms/use-keep-values";
import { Markdown } from "@/components/learning/markdown";
import type { FormState } from "@/lib/validations/auth";
import type { Lesson, Subtopic } from "@/services/curriculum";
import { deleteLesson, saveLesson } from "../../curriculum/actions";

const SELECT_CLS =
  "h-11 w-full rounded-xl border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const STARTER = `## What you'll learn

- First key idea
- Second key idea

## Worked example

**Question:** …

**Answer:** …

> Tip: a short reminder that helps in the exam.
`;

export function LessonEditor({ lesson, subtopics }: { lesson: Lesson; subtopics: Subtopic[] }) {
  const [body, setBody] = useState(lesson.bodyMd || STARTER);
  const [state, action, isPending] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await saveLesson(prev, formData);
    if (result.ok && result.message) toast.success(result.message);
    return result;
  }, {});
  const keep = useKeepValues(action, isPending);
  const errors = state.ok ? undefined : state.fieldErrors;
  const published = lesson.status === "published";

  return (
    <div className="space-y-6">
      <form onSubmit={keep.onSubmit} className="space-y-6" noValidate>
        <input type="hidden" name="id" value={lesson.id} />

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="flex items-center gap-3 text-2xl font-bold">
            Edit lesson
            <Badge variant={published ? "success" : "outline"}>{published ? "Published" : "Draft"}</Badge>
          </h1>
          <div className="flex flex-wrap gap-2">
            <SubmitButton status={keep.status} name="intent" value="save" variant="outline" pendingText="Saving…">
              Save
            </SubmitButton>
            {published ? (
              <SubmitButton status={keep.status} name="intent" value="unpublish" variant="outline" pendingText="Saving…">
                Move to draft
              </SubmitButton>
            ) : (
              <SubmitButton status={keep.status} name="intent" value="publish" pendingText="Publishing…">
                Publish
              </SubmitButton>
            )}
          </div>
        </div>

        {state.message && !state.ok && <FormMessage>{state.message}</FormMessage>}

        <div className="grid gap-4 rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:grid-cols-2">
          <FormField id="title" label="Title" defaultValue={lesson.title} error={errors?.title} className="sm:col-span-2" />
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="summary">Summary (optional)</Label>
            <Textarea id="summary" name="summary" defaultValue={lesson.summary ?? ""} rows={2} maxLength={300} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="subtopicId">Subtopic (optional)</Label>
            <select id="subtopicId" name="subtopicId" defaultValue={lesson.subtopicId ?? ""} className={SELECT_CLS}>
              <option value="">Whole topic</option>
              {subtopics.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <FormField
            id="estimatedMinutes"
            label="Reading time (minutes)"
            type="number"
            min={1}
            max={120}
            defaultValue={lesson.estimatedMinutes}
            error={errors?.estimatedMinutes}
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="bodyMd">Lesson (Markdown)</Label>
            <Textarea
              id="bodyMd"
              name="bodyMd"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={24}
              className="font-mono text-sm"
              aria-describedby="bodyMd-help"
            />
            <p id="bodyMd-help" className="text-xs text-muted-foreground">
              Use ## for headings, - for lists, **bold**, and &gt; for tips. Images and HTML aren&apos;t shown.
            </p>
            {errors?.bodyMd && <p className="text-xs font-medium text-destructive">{errors.bodyMd[0]}</p>}
          </div>
          <div className="space-y-1.5">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Eye className="size-4" aria-hidden /> Preview
            </p>
            <div className="max-h-[38rem] overflow-y-auto rounded-2xl bg-white p-6 shadow-card ring-1 ring-slate-900/5">
              <Markdown>{body}</Markdown>
            </div>
          </div>
        </div>
      </form>

      <form action={deleteLesson} className="border-t pt-6">
        <input type="hidden" name="id" value={lesson.id} />
        <input type="hidden" name="topicId" value={lesson.topic.id} />
        <Button
          type="submit"
          variant="ghost"
          className="text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={(e) => {
            if (!confirm("Delete this lesson? This can't be undone.")) e.preventDefault();
          }}
        >
          <Trash2 aria-hidden /> Delete lesson
        </Button>
      </form>
    </div>
  );
}
