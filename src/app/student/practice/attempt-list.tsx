import Link from "next/link";
import { ChevronRight, RotateCcw, Timer } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { percent, type AttemptSummary } from "@/services/quizzes/types";

const when = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Europe/London" });

/** Recent practice sessions; in-progress ones continue, finished ones open their results. */
export function AttemptList({ attempts, hrefBase = "/student/practice" }: { attempts: AttemptSummary[]; hrefBase?: string | null }) {
  return (
    <ul className="divide-y">
      {attempts.map((a) => {
        const done = a.status === "completed";
        const pct = percent(a.correctCount, a.questionCount);
        const body = (
          <>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="truncate font-medium">{a.topicName}</span>
                {a.isRetry && <Badge variant="outline" className="gap-1"><RotateCcw className="size-3" aria-hidden /> Retry</Badge>}
                {a.timed && <Badge variant="outline" className="gap-1"><Timer className="size-3" aria-hidden /> Timed</Badge>}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {a.subjectName} · {when.format(new Date(a.startedAt))}
              </span>
            </span>
            {done ? (
              <span className="shrink-0 text-right">
                <span className="block font-semibold tabular-nums">{a.correctCount}/{a.questionCount}</span>
                <span className="block text-xs text-muted-foreground tabular-nums">{pct}%</span>
              </span>
            ) : (
              <Badge variant="warning" className="shrink-0">{a.answeredCount}/{a.questionCount} · Continue</Badge>
            )}
          </>
        );
        return (
          <li key={a.id}>
            {hrefBase ? (
              <Link href={done ? `${hrefBase}/${a.id}/results` : `${hrefBase}/${a.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 sm:px-5">
                {body}
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            ) : (
              <div className="flex items-center gap-3 px-4 py-3 sm:px-5">{body}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
