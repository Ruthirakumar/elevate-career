import { AlertTriangle, CheckCircle2, Info, Link2 } from "lucide-react";
import Link from "next/link";
import type { QuestionValidation } from "@/services/questions/types";

/** What the automatic checks found on an AI question: flags block "AI validated"; warnings don't. */
export function ValidationPanel({ validation, compact = false }: { validation: QuestionValidation; compact?: boolean }) {
  const { flags, warnings, crossCheck, similar } = validation;
  const clean = !flags.length && !warnings.length;
  return (
    <div className="space-y-2 text-sm">
      {clean && (
        <p className="flex items-start gap-2 text-emerald-700">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden /> Passed every automatic check.
        </p>
      )}
      {flags.length > 0 && (
        <ul className="space-y-1.5" aria-label="Flags">
          {flags.map((f) => (
            <li key={f.code + f.message} className="flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-red-800 ring-1 ring-red-200">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span className="min-w-0 break-words">{f.message}</span>
            </li>
          ))}
        </ul>
      )}
      {warnings.length > 0 && (
        <ul className="space-y-1.5" aria-label="Warnings">
          {warnings.map((w) => (
            <li key={w.code + w.message} className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2 text-amber-900 ring-1 ring-amber-200">
              <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
              <span className="min-w-0 break-words">{w.message}</span>
            </li>
          ))}
        </ul>
      )}
      {crossCheck && (!compact || !crossCheck.agrees || crossCheck.issue) && (
        <p className="break-words text-muted-foreground">
          <span className="font-medium text-foreground">Independent check:</span> answered “{crossCheck.answer}” (
          {crossCheck.agrees ? "agrees" : "disagrees"}, {crossCheck.confidence} confidence
          {crossCheck.ambiguous ? ", found it ambiguous" : ""}){crossCheck.issue ? ` — ${crossCheck.issue}` : "."}
        </p>
      )}
      {similar.length > 0 && (
        <div>
          <p className="font-medium">Similar questions already in the bank</p>
          <ul className="mt-1 space-y-1">
            {similar.map((s) => (
              <li key={s.id} className="flex min-w-0 items-start gap-2">
                <Link2 className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
                <Link href={`/admin/questions/${s.id}`} className="min-w-0 truncate text-primary underline-offset-2 hover:underline">
                  {Math.round(s.similarity * 100)}% · {s.stem}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
