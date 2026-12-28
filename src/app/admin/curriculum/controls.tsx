"use client";

import { useActionState, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Eye, EyeOff, Pencil, Plus, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { useKeepValues } from "@/components/forms/use-keep-values";
import type { FormState } from "@/lib/validations/auth";
import type { Subject, Subtopic, Topic } from "@/services/curriculum";
import {
  addSubtopic,
  deleteSubject,
  deleteSubtopic,
  deleteTopic,
  saveSubject,
  saveTopic,
} from "./actions";

const SELECT_CLS =
  "h-11 w-full rounded-xl border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const THEME_OPTIONS = [
  { value: "maths", label: "Blue (Mathematics)" },
  { value: "english", label: "Teal (English)" },
  { value: "verbal", label: "Purple (Verbal Reasoning)" },
  { value: "nonverbal", label: "Amber (Non-Verbal Reasoning)" },
  { value: "default", label: "Grey (other)" },
];

/** Wraps a FormState action so success closes the dialog and shows a toast. */
function useDialogAction(action: (s: FormState, f: FormData) => Promise<FormState>, onDone: () => void) {
  return useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await action(prev, formData);
    if (result.ok) {
      if (result.message) toast.success(result.message);
      onDone();
    }
    return result;
  }, {});
}

function ActiveCheckbox({ defaultChecked, label }: { defaultChecked: boolean; label: string }) {
  return (
    <label className="flex items-center gap-3 rounded-xl bg-muted/60 p-3 text-sm">
      <input type="checkbox" name="isActive" defaultChecked={defaultChecked} className="size-4 accent-primary" />
      {label}
    </label>
  );
}

export function SubjectDialog({ subject }: { subject?: Subject }) {
  const [open, setOpen] = useState(false);
  const [state, action, isPending] = useDialogAction(saveSubject, () => setOpen(false));
  const keep = useKeepValues(action, isPending);
  const errors = state.ok ? undefined : state.fieldErrors;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {subject ? (
          <Button variant="ghost" size="icon-sm" aria-label={`Edit ${subject.name}`}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Add subject
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{subject ? `Edit ${subject.name}` : "Add a subject"}</DialogTitle>
          <DialogDescription>Subjects group topics. Hidden subjects aren&apos;t shown to students.</DialogDescription>
        </DialogHeader>
        <form onSubmit={keep.onSubmit} className="space-y-4" noValidate>
          <input type="hidden" name="id" value={subject?.id ?? ""} />
          {state.message && !state.ok && <FormMessage>{state.message}</FormMessage>}
          <FormField id="name" label="Name" defaultValue={subject?.name} error={errors?.name} autoComplete="off" />
          <div className="space-y-1.5">
            <Label htmlFor="description">Short description (optional)</Label>
            <Textarea id="description" name="description" defaultValue={subject?.description ?? ""} rows={2} maxLength={300} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="themeKey">Colour theme</Label>
            <select id="themeKey" name="themeKey" defaultValue={subject?.themeKey ?? "default"} className={SELECT_CLS}>
              {THEME_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <ActiveCheckbox defaultChecked={subject?.isActive ?? true} label="Visible to students" />
          <DialogFooter>
            <SubmitButton status={keep.status} pendingText="Saving…">{subject ? "Save changes" : "Add subject"}</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TopicDialog({ subjectId, topic }: { subjectId: string; topic?: Topic }) {
  const [open, setOpen] = useState(false);
  const [state, action, isPending] = useDialogAction(saveTopic, () => setOpen(false));
  const keep = useKeepValues(action, isPending);
  const errors = state.ok ? undefined : state.fieldErrors;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {topic ? (
          <Button variant="ghost" size="icon-sm" aria-label={`Edit ${topic.name}`}>
            <Pencil aria-hidden />
          </Button>
        ) : (
          <Button>
            <Plus aria-hidden /> Add topic
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{topic ? `Edit ${topic.name}` : "Add a topic"}</DialogTitle>
          <DialogDescription>Topics hold subtopics, lessons and (soon) questions.</DialogDescription>
        </DialogHeader>
        <form onSubmit={keep.onSubmit} className="space-y-4" noValidate>
          <input type="hidden" name="id" value={topic?.id ?? ""} />
          <input type="hidden" name="subjectId" value={subjectId} />
          {state.message && !state.ok && <FormMessage>{state.message}</FormMessage>}
          <FormField id="name" label="Name" defaultValue={topic?.name} error={errors?.name} autoComplete="off" />
          <div className="space-y-1.5">
            <Label htmlFor="description">Short description (optional)</Label>
            <Textarea id="description" name="description" defaultValue={topic?.description ?? ""} rows={2} maxLength={300} />
          </div>
          <ActiveCheckbox defaultChecked={topic?.isActive ?? true} label="Visible to students" />
          <DialogFooter>
            <SubmitButton status={keep.status} pendingText="Saving…">{topic ? "Save changes" : "Add topic"}</SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function OrderButtons({
  id,
  parentId,
  action,
  isFirst,
  isLast,
  name,
}: {
  id: string;
  parentId?: string;
  action: (formData: FormData) => Promise<void>;
  isFirst: boolean;
  isLast: boolean;
  name: string;
}) {
  return (
    <div className="flex">
      {(["up", "down"] as const).map((dir) => (
        <form key={dir} action={action}>
          <input type="hidden" name="id" value={id} />
          {parentId && <input type="hidden" name="parentId" value={parentId} />}
          <input type="hidden" name="direction" value={dir} />
          <Button
            type="submit"
            variant="ghost"
            size="icon-sm"
            disabled={dir === "up" ? isFirst : isLast}
            aria-label={`Move ${name} ${dir}`}
          >
            {dir === "up" ? <ArrowUp aria-hidden /> : <ArrowDown aria-hidden />}
          </Button>
        </form>
      ))}
    </div>
  );
}

export function VisibilityButton({
  id,
  isActive,
  action,
  name,
}: {
  id: string;
  isActive: boolean;
  action: (formData: FormData) => Promise<void>;
  name: string;
}) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!isActive)} />
      <Button type="submit" variant="ghost" size="icon-sm" aria-label={isActive ? `Hide ${name} from students` : `Show ${name} to students`}>
        {isActive ? <Eye aria-hidden /> : <EyeOff aria-hidden className="text-muted-foreground" />}
      </Button>
    </form>
  );
}

export function DeleteButton({ id, name, kind }: { id: string; name: string; kind: "subject" | "topic" }) {
  const [open, setOpen] = useState(false);
  const [state, action] = useDialogAction(kind === "subject" ? deleteSubject : deleteTopic, () => {
    toast.success(`${name} deleted.`);
    setOpen(false);
  });
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={`Delete ${name}`} className="text-destructive hover:bg-destructive/10 hover:text-destructive">
          <Trash2 aria-hidden />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete {name}?</DialogTitle>
          <DialogDescription>
            Only empty {kind === "subject" ? "subjects (no topics)" : "topics (no lessons)"} can be deleted. To keep
            it but stop students seeing it, hide it instead.
          </DialogDescription>
        </DialogHeader>
        <form action={action}>
          <input type="hidden" name="id" value={id} />
          {state.message && !state.ok && <FormMessage>{state.message}</FormMessage>}
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <SubmitButton variant="destructive" pendingText="Deleting…">
              Delete
            </SubmitButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SubtopicEditor({ topicId, subtopics }: { topicId: string; subtopics: Subtopic[] }) {
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action] = useActionState<FormState, FormData>(async (prev, formData) => {
    const result = await addSubtopic(prev, formData);
    if (result.ok) formRef.current?.reset();
    return result;
  }, {});

  return (
    <div className="space-y-2">
      <ul className="flex flex-wrap gap-1.5" aria-label="Subtopics">
        {subtopics.length === 0 && <li className="text-xs text-muted-foreground">No subtopics yet.</li>}
        {subtopics.map((s) => (
          <li key={s.id} className="flex items-center gap-1 rounded-full bg-muted py-0.5 pr-1 pl-2.5 text-xs font-medium">
            {s.name}
            <form action={deleteSubtopic}>
              <input type="hidden" name="id" value={s.id} />
              <button
                type="submit"
                className="grid size-5 place-items-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                aria-label={`Remove subtopic ${s.name}`}
              >
                <X className="size-3" aria-hidden />
              </button>
            </form>
          </li>
        ))}
      </ul>
      <form ref={formRef} action={action} className="flex max-w-sm gap-2" noValidate>
        <input type="hidden" name="topicId" value={topicId} />
        <label htmlFor={`sub-${topicId}`} className="sr-only">
          New subtopic
        </label>
        <input
          id={`sub-${topicId}`}
          name="name"
          placeholder="Add a subtopic…"
          maxLength={80}
          className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-transparent px-2.5 text-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
        <SubmitButton size="sm" variant="outline" pendingText="Adding…">
          Add
        </SubmitButton>
      </form>
      {!state.ok && state.fieldErrors?.name && <p className="text-xs text-destructive">{state.fieldErrors.name[0]}</p>}
      {!state.ok && state.message && <p className="text-xs text-destructive">{state.message}</p>}
    </div>
  );
}
