"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { ReviewItem } from "@/services/questions";
import { bulkChangeStatus } from "../actions";
import { ReviewCard } from "./review-card";

export function ReviewQueue({ items }: { items: ReviewItem[] }) {
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();
  const unflagged = items.filter((q) => !(q.validation?.flags.length ?? 0) && q.status !== "draft").map((q) => q.id);
  const visible = new Set(items.map((q) => q.id));
  const chosen = [...selected].filter((id) => visible.has(id));

  const run = (ids: string[], to: "approved" | "published") =>
    startTransition(async () => {
      const r = await bulkChangeStatus({ ids, to });
      (r.ok ? toast.success : toast.error)(r.message ?? "Done.");
      if (r.ok) setSelected(new Set());
    });

  return (
    <>
      <div className="sticky top-16 z-10 -mx-4 mb-4 flex flex-wrap items-center gap-2 border-b bg-background/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:px-4">
        <p className="mr-auto text-sm text-muted-foreground" aria-live="polite">
          {chosen.length ? `${chosen.length} selected` : `${unflagged.length} on this page passed every check`}
        </p>
        {chosen.length > 0 ? (
          <>
            <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())} disabled={pending}>Clear</Button>
            <Button size="sm" variant="outline" onClick={() => run(chosen, "approved")} disabled={pending}>Approve selected</Button>
            <Button size="sm" onClick={() => run(chosen, "published")} disabled={pending}>Approve and publish selected</Button>
          </>
        ) : (
          <>
            <Button size="sm" variant="outline" onClick={() => setSelected(new Set(items.map((q) => q.id)))} disabled={pending}>Select all</Button>
            <Button size="sm" onClick={() => run(unflagged, "published")} disabled={pending || !unflagged.length}>
              {pending ? "Working…" : "Publish all that passed"}
            </Button>
          </>
        )}
      </div>
      <div className="space-y-4">
        {items.map((q) => (
          <ReviewCard
            key={q.id}
            item={q}
            selected={selected.has(q.id)}
            onSelect={(on) =>
              setSelected((s) => {
                const next = new Set(s);
                if (on) next.add(q.id);
                else next.delete(q.id);
                return next;
              })
            }
          />
        ))}
      </div>
    </>
  );
}
