"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DIFFICULTY_LABEL,
  STATUS_BADGE,
  STATUS_LABEL,
  TYPE_LABEL,
  type QuestionSummary,
} from "@/services/questions/types";
import { bulkChangeStatus } from "./actions";

const BULK = [
  { to: "pending_review", label: "Submit for review" },
  { to: "approved", label: "Approve" },
  { to: "published", label: "Publish" },
  { to: "archived", label: "Archive" },
] as const;

/** Plain text preview of a Markdown stem. */
function plain(stem: string) {
  return stem.replace(/[*_`#>|]/g, "").replace(/\s+/g, " ").trim();
}

export function QuestionList({ items }: { items: QuestionSummary[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();
  const allSelected = items.length > 0 && items.every((q) => selected.has(q.id));

  const toggle = (id: string, on: boolean) =>
    setSelected((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  function run(to: (typeof BULK)[number]["to"]) {
    const ids = items.filter((q) => selected.has(q.id)).map((q) => q.id);
    startTransition(async () => {
      const result = await bulkChangeStatus({ ids, to });
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
      setSelected(new Set());
    });
  }

  if (items.length === 0) {
    return (
      <div className="rounded-2xl bg-white p-10 text-center shadow-card ring-1 ring-slate-900/5">
        <p className="font-medium">No questions match.</p>
        <p className="mt-1 text-sm text-muted-foreground">Try clearing the filters, or add a question.</p>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5">
      <div className="flex flex-wrap items-center gap-3 border-b bg-slate-50/70 px-4 py-2.5">
        <label className="flex items-center gap-2 text-sm">
          <Checkbox
            checked={allSelected}
            onCheckedChange={(v) => setSelected(v ? new Set(items.map((q) => q.id)) : new Set())}
            aria-label="Select all questions on this page"
          />
          {selected.size ? `${selected.size} selected` : "Select"}
        </label>
        {selected.size > 0 && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Bulk actions">
            {BULK.map((b) => (
              <Button key={b.to} size="sm" variant={b.to === "archived" ? "outline" : "secondary"} disabled={pending} onClick={() => run(b.to)}>
                {b.label}
              </Button>
            ))}
          </div>
        )}
      </div>
      <ul className="divide-y">
        {items.map((q) => (
          <li key={q.id} className="flex items-start gap-3 px-4 py-3.5">
            <Checkbox
              className="mt-1"
              checked={selected.has(q.id)}
              onCheckedChange={(v) => toggle(q.id, v === true)}
              aria-label={`Select question: ${plain(q.stem).slice(0, 60)}`}
            />
            <div className="min-w-0 flex-1">
              <Link href={`/admin/questions/${q.id}`} className="line-clamp-2 font-medium hover:text-primary hover:underline">
                {plain(q.stem)}
              </Link>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                <span>
                  {q.subjectName} · {q.topicName}
                </span>
                <span aria-hidden>·</span>
                <span>{TYPE_LABEL[q.type]}</span>
                <span aria-hidden>·</span>
                <span>{DIFFICULTY_LABEL[q.difficulty]}</span>
                <span aria-hidden>·</span>
                <span>
                  {q.marks} mark{q.marks === 1 ? "" : "s"}
                </span>
                {q.source === "ai" && (
                  <Badge variant="purple" className="gap-1">
                    <Sparkles className="size-3" aria-hidden /> AI
                  </Badge>
                )}
              </p>
            </div>
            <Badge variant={STATUS_BADGE[q.status]} className="shrink-0">
              {STATUS_LABEL[q.status]}
            </Badge>
          </li>
        ))}
      </ul>
    </div>
  );
}
