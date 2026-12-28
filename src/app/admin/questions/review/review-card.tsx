"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { Pencil, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { SubmitButton } from "@/components/forms/submit-button";
import { QuestionPreview } from "@/components/quiz/question-preview";
import { ValidationPanel } from "@/components/quiz/validation-panel";
import type { FormState } from "@/lib/validations/auth";
import { DIFFICULTY_LABEL, STATUS_BADGE, STATUS_LABEL, TYPE_LABEL } from "@/services/questions/types";
import type { ReviewItem } from "@/services/questions";
import { regenerateQuestionAction, type RegenerateState } from "../../ai/actions";
import { changeQuestionStatus } from "../actions";

function toastResult<S extends FormState>(r: S): S {
  if (r.message) (r.ok ? toast.success : toast.error)(r.message);
  return r;
}

export function ReviewCard({
  item,
  selected,
  onSelect,
}: {
  item: ReviewItem;
  selected: boolean;
  onSelect: (on: boolean) => void;
}) {
  const [, statusAction] = useActionState<FormState, FormData>(async (p, f) => toastResult(await changeQuestionStatus(p, f)), {});
  const [regen, regenAction] = useActionState<RegenerateState, FormData>(async (p, f) => toastResult(await regenerateQuestionAction(p, f)), {});
  const [mode, setMode] = useState<"none" | "reject" | "regenerate">("none");
  const flagged = (item.validation?.flags.length ?? 0) > 0;
  const headingId = `q-${item.id}`;

  return (
    <article aria-labelledby={headingId} className="overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b bg-slate-50/60 px-4 py-3 sm:px-5">
        <Checkbox
          checked={selected}
          onCheckedChange={(v) => onSelect(v === true)}
          aria-label="Select this question"
          className="size-5"
        />
        <h2 id={headingId} className="min-w-0 flex-1 truncate text-sm font-medium">
          {item.subjectName} · {item.topicName}
          {item.subtopicName ? ` · ${item.subtopicName}` : ""}
        </h2>
        <div className="flex flex-wrap gap-1.5">
          <Badge variant={STATUS_BADGE[item.status]}>{STATUS_LABEL[item.status]}</Badge>
          {flagged && <Badge variant="destructive">Flagged</Badge>}
          <Badge variant="outline">{TYPE_LABEL[item.type]}</Badge>
          <Badge variant="outline">{DIFFICULTY_LABEL[item.difficulty]}</Badge>
        </div>
      </header>

      <div className="grid gap-5 p-4 sm:p-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <QuestionPreview question={{ ...item, diagramSvg: item.diagramSvg }} />
        </div>
        <div className="min-w-0 space-y-4 lg:border-l lg:pl-5">
          {item.validation ? (
            <ValidationPanel validation={item.validation} compact />
          ) : (
            <p className="text-sm text-muted-foreground">No automatic checks recorded.</p>
          )}
        </div>
      </div>

      <footer className="space-y-3 border-t px-4 py-3 sm:px-5">
        <form action={statusAction} className="flex flex-wrap gap-2">
          <input type="hidden" name="id" value={item.id} />
          <SubmitButton name="to" value="approve_publish" pendingText="Publishing…" className="flex-1 sm:flex-none">
            Approve and publish
          </SubmitButton>
          <SubmitButton name="to" value="approved" variant="outline" pendingText="Approving…" className="flex-1 sm:flex-none">
            Approve
          </SubmitButton>
          <Button type="button" variant="outline" className="flex-1 sm:flex-none" aria-expanded={mode === "reject"} onClick={() => setMode(mode === "reject" ? "none" : "reject")}>
            <X aria-hidden /> Reject
          </Button>
          <Button type="button" variant="outline" className="flex-1 sm:flex-none" aria-expanded={mode === "regenerate"} onClick={() => setMode(mode === "regenerate" ? "none" : "regenerate")}>
            <RefreshCw aria-hidden /> Regenerate
          </Button>
          <Button asChild variant="ghost" className="flex-1 sm:flex-none">
            <Link href={`/admin/questions/${item.id}`}>
              <Pencil aria-hidden /> Edit
            </Link>
          </Button>
        </form>

        {mode === "reject" && (
          <form action={statusAction} className="space-y-2 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-900/5">
            <input type="hidden" name="id" value={item.id} />
            <label htmlFor={`reject-${item.id}`} className="text-sm font-medium">Why are you rejecting it?</label>
            <Textarea id={`reject-${item.id}`} name="note" required maxLength={500} rows={2} placeholder="For example: two options are correct." />
            <SubmitButton name="to" value="rejected" variant="destructive" pendingText="Rejecting…" className="w-full sm:w-auto">
              Reject question
            </SubmitButton>
          </form>
        )}

        {mode === "regenerate" && (
          <form action={regenAction} className="space-y-2 rounded-xl bg-slate-50 p-3 ring-1 ring-slate-900/5">
            <input type="hidden" name="id" value={item.id} />
            <label htmlFor={`regen-${item.id}`} className="text-sm font-medium">What should the replacement fix? (optional)</label>
            <Textarea id={`regen-${item.id}`} name="reason" maxLength={300} rows={2} placeholder="For example: make the distractors more plausible." />
            <p className="text-xs text-muted-foreground">Claude writes one new question and checks it. This one is then archived or rejected. Costs a few cents.</p>
            <SubmitButton pendingText="Writing a replacement…" className="w-full sm:w-auto">
              <RefreshCw aria-hidden /> Write a replacement
            </SubmitButton>
            {regen.newId && (
              <p className="text-sm">
                <Link href={`/admin/questions/${regen.newId}`} className="font-medium text-primary underline">Open the replacement</Link>
              </p>
            )}
          </form>
        )}
      </footer>
    </article>
  );
}
