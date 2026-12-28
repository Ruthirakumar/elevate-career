"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DIFFICULTY_LABEL, STATUS_LABEL, TYPE_LABEL, type Difficulty, type QuestionStatus } from "@/services/questions/types";
import type { MockPaperQuestion } from "@/services/mocks/types";
import { addMockQuestions, changeMockQuestion } from "../actions";

const plain = (s: string) => s.replace(/[*_`#>|]/g, "").replace(/\s+/g, " ").trim();

function Meta({ q }: { q: MockPaperQuestion }) {
  return (
    <span className="mt-1 flex flex-wrap gap-1.5">
      <Badge variant="outline">{q.subjectName} · {q.topicName}</Badge>
      <Badge variant="outline">{TYPE_LABEL[q.type]}</Badge>
      <Badge variant="outline">{DIFFICULTY_LABEL[q.difficulty as Difficulty] ?? q.difficulty}</Badge>
      {q.status !== "published" && <Badge variant="warning">{STATUS_LABEL[q.status as QuestionStatus] ?? q.status}</Badge>}
    </span>
  );
}

/** The mock's questions in order, with reorder and remove while it's a draft. */
export function Paper({ mockId, questions, editable }: { mockId: string; questions: MockPaperQuestion[]; editable: boolean }) {
  const [pending, start] = useTransition();
  const run = (questionId: string, op: "up" | "down" | "remove") =>
    start(async () => {
      const r = await changeMockQuestion({ mockId, questionId, op });
      if (!r.ok) toast.error(r.message ?? "Couldn't change the paper.");
    });

  if (!questions.length) return <p className="p-5 text-sm text-muted-foreground">No questions yet. Add some from the list below.</p>;
  return (
    <ol className="divide-y" aria-busy={pending}>
      {questions.map((q, i) => (
        <li key={q.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-muted text-sm font-semibold tabular-nums">{q.position}</span>
          <span className="min-w-0 flex-1 text-sm">
            <Link href={`/admin/questions/${q.id}`} className="line-clamp-2 hover:text-primary hover:underline">{plain(q.stem)}</Link>
            <Meta q={q} />
          </span>
          {editable && (
            <span className="flex shrink-0 flex-col gap-1 sm:flex-row">
              <Button type="button" size="icon-sm" variant="ghost" disabled={pending || i === 0} onClick={() => run(q.id, "up")} aria-label={`Move question ${q.position} up`}>
                <ArrowUp aria-hidden />
              </Button>
              <Button type="button" size="icon-sm" variant="ghost" disabled={pending || i === questions.length - 1} onClick={() => run(q.id, "down")} aria-label={`Move question ${q.position} down`}>
                <ArrowDown aria-hidden />
              </Button>
              <Button type="button" size="icon-sm" variant="ghost" className="text-destructive hover:text-destructive" disabled={pending} onClick={() => run(q.id, "remove")} aria-label={`Remove question ${q.position}`}>
                <Trash2 aria-hidden />
              </Button>
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/** Approved and published questions to add, with multi-select. */
export function Picker({ mockId, questions }: { mockId: string; questions: MockPaperQuestion[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [pending, start] = useTransition();
  const add = (ids: string[]) =>
    start(async () => {
      const r = await addMockQuestions({ mockId, questionIds: ids });
      (r.ok ? toast.success : toast.error)(r.message ?? "Done.");
      if (r.ok) setSelected([]);
    });

  if (!questions.length) return <p className="p-5 text-sm text-muted-foreground">No approved or published questions match. Try other filters.</p>;
  return (
    <>
      <div className="flex flex-wrap items-center gap-2 border-b bg-slate-50/60 px-4 py-2.5 sm:px-5">
        <p className="mr-auto text-sm text-muted-foreground" aria-live="polite">{selected.length ? `${selected.length} selected` : `${questions.length} shown`}</p>
        <Button type="button" size="sm" variant="outline" disabled={pending} onClick={() => setSelected(selected.length === questions.length ? [] : questions.map((q) => q.id))}>
          {selected.length === questions.length ? "Clear" : "Select all"}
        </Button>
        <Button type="button" size="sm" disabled={pending || !selected.length} onClick={() => add(selected)}>
          <Plus aria-hidden /> Add selected
        </Button>
      </div>
      <ul className="divide-y">
        {questions.map((q) => (
          <li key={q.id} className="flex items-start gap-3 px-4 py-3 sm:px-5">
            <Checkbox
              className="mt-1 size-5"
              checked={selected.includes(q.id)}
              onCheckedChange={(v) => setSelected((s) => (v ? [...s, q.id] : s.filter((x) => x !== q.id)))}
              aria-label={`Select: ${plain(q.stem).slice(0, 60)}`}
            />
            <span className="min-w-0 flex-1 text-sm">
              <span className="line-clamp-2">{plain(q.stem)}</span>
              <Meta q={q} />
            </span>
            <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => add([q.id])} aria-label={`Add: ${plain(q.stem).slice(0, 60)}`}>
              <Plus aria-hidden /> <span className="hidden sm:inline">Add</span>
            </Button>
          </li>
        ))}
      </ul>
    </>
  );
}
