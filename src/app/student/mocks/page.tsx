import type { Metadata } from "next";
import Link from "next/link";
import { NotConnected } from "@/components/dashboard/not-connected";
import { ChevronRight, Clock, FileText, ListChecks } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { availableMocks, listMockAttempts } from "@/services/mocks";
import { percent } from "@/services/quizzes/types";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Mock exams" };

const when = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "Europe/London" });

export default async function StudentMocksPage() {
  const user = await requireRole("student");
  const [mocks, history] = await Promise.all([availableMocks(), listMockAttempts(user.id, 10)]);
  if (history === null) {
    return (
      <>
        <PageHeader title="Mock exams" description="Practise under exam conditions: one sitting, a countdown, and your results at the end." />
        <NotConnected what="Mock exams" migration="0007" />
      </>
    );
  }

  return (
    <>
      <PageHeader title="Mock exams" description="Practise under exam conditions: one sitting, a countdown, and your results at the end." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div>
          {mocks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <FileText className="mx-auto size-8 text-muted-foreground" aria-hidden />
              <p className="mt-2 font-medium">No mock exams yet</p>
              <p className="mt-1 text-sm text-muted-foreground">When one is ready, it will appear here.</p>
            </div>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2">
              {mocks.map((m) => (
                <li key={m.id} className="flex flex-col rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5">
                  <h2 className="font-semibold">{m.title}</h2>
                  <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-sm text-muted-foreground">
                    <span className="flex items-center gap-1"><ListChecks className="size-4" aria-hidden /> {m.questionCount} questions</span>
                    <span className="flex items-center gap-1"><Clock className="size-4" aria-hidden /> {m.timeLimitMinutes} minutes</span>
                  </p>
                  {m.subjects.length > 0 && (
                    <p className="mt-2 flex flex-wrap gap-1.5">{m.subjects.map((s) => <Badge key={s} variant="outline">{s}</Badge>)}</p>
                  )}
                  {m.lastScore !== null && m.lastMax !== null && m.lastAttemptId && (
                    <p className="mt-3 text-sm">
                      Last time: <Link href={`/student/mocks/attempt/${m.lastAttemptId}/results`} className="font-semibold text-primary underline-offset-2 hover:underline">{m.lastScore}/{m.lastMax} ({percent(m.lastScore, m.lastMax)}%)</Link>
                    </p>
                  )}
                  <div className="mt-auto pt-4">
                    {m.openAttemptId ? (
                      <Button asChild className="w-full"><Link href={`/student/mocks/attempt/${m.openAttemptId}`}>Continue</Link></Button>
                    ) : (
                      <Button asChild variant={m.lastAttemptId ? "outline" : "default"} className="w-full">
                        <Link href={`/student/mocks/${m.id}`}>{m.lastAttemptId ? "Sit it again" : "Start"}</Link>
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <aside aria-labelledby="history-heading" className="self-start overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5">
          <h2 id="history-heading" className="border-b px-4 py-3 font-semibold sm:px-5">Your results</h2>
          {history.filter((h) => h.status === "submitted").length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">Your mock exam results will appear here.</p>
          ) : (
            <ul className="divide-y">
              {history.filter((h) => h.status === "submitted").map((h) => (
                <li key={h.id}>
                  <Link href={`/student/mocks/attempt/${h.id}/results`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 sm:px-5">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{h.title}</span>
                      <span className="block text-xs text-muted-foreground">{h.submittedAt ? when.format(new Date(h.submittedAt)) : ""}</span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block font-semibold tabular-nums">{h.score}/{h.maxScore}</span>
                      <span className="block text-xs text-muted-foreground tabular-nums">{percent(h.score ?? 0, h.maxScore)}%</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </>
  );
}
