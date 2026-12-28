import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, ChevronRight, ListChecks, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { PageHeader } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { requireRole } from "@/lib/auth/session";
import { formatUsd, JOB_STATUS_BADGE, JOB_STATUS_LABEL } from "@/services/ai/job-types";
import { listJobs, listUsage, monthSummary } from "@/services/ai/jobs";
import { getAiSettings } from "@/services/ai/usage";
import { AiSettingsForm } from "./settings-form";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "AI" };

const PURPOSE: Record<string, string> = {
  question_generation: "Question generation",
  question_cross_check: "Independent check",
  question_regeneration: "Regenerate question",
  lesson_generation: "Lesson generation",
};
const when = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" });

export default async function AiPage() {
  await requireRole("admin");
  const [settings, month, jobs, usage] = await Promise.all([getAiSettings(), monthSummary(), listJobs(15), listUsage(25)]);
  const pct = settings.monthlyBudgetUsd > 0 ? Math.min(100, Math.round((month.costUsd / settings.monthlyBudgetUsd) * 100)) : 100;

  return (
    <>
      <PageHeader
        title="AI"
        description="Claude writes questions and lessons in advance; students never trigger an AI call. Every call is priced and logged here."
        actions={
          <Button asChild>
            <Link href="/admin/questions/generate">
              <Sparkles aria-hidden /> Generate questions
            </Link>
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <section aria-labelledby="month-heading" className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:p-6">
          <h2 id="month-heading" className="font-semibold">This month</h2>
          <p className="mt-3 text-3xl font-bold tabular-nums">
            {formatUsd(month.costUsd)} <span className="text-base font-medium text-muted-foreground">of {formatUsd(settings.monthlyBudgetUsd)}</span>
          </p>
          <Progress value={pct} className={cn("mt-3", pct >= 90 && "[&>div]:bg-destructive")} aria-label={`${pct}% of the monthly budget used`} />
          <dl className="mt-5 grid grid-cols-2 gap-3 text-sm">
            {[
              ["Claude calls", month.calls.toLocaleString("en-GB")],
              ["Failed calls", month.failedCalls.toLocaleString("en-GB")],
              ["Input tokens", month.inputTokens.toLocaleString("en-GB")],
              ["Output tokens", month.outputTokens.toLocaleString("en-GB")],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-900/5">
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="mt-0.5 font-semibold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
          {!settings.generationEnabled && <Badge variant="destructive" className="mt-4">Generation is switched off</Badge>}
        </section>

        <section aria-labelledby="settings-heading" className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:p-6">
          <h2 id="settings-heading" className="mb-4 font-semibold">Settings</h2>
          <AiSettingsForm settings={settings} />
        </section>
      </div>

      <section aria-labelledby="jobs-heading" className="mt-6 overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5">
        <h2 id="jobs-heading" className="border-b px-4 py-3 font-semibold sm:px-5">Recent jobs</h2>
        {jobs.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">No jobs yet. Generate questions, or use “Generate with Claude” on a topic’s lessons.</p>
        ) : (
          <ul className="divide-y">
            {jobs.map((j) => (
              <li key={j.id}>
                <Link href={`/admin/ai/jobs/${j.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50 sm:px-5">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-muted text-muted-foreground" aria-hidden>
                    {j.kind === "questions" ? <ListChecks className="size-4" /> : <BookOpen className="size-4" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {j.requestedCount} {j.kind} · {j.topicName}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {j.subjectName} · {when.format(new Date(j.createdAt))} · {j.producedCount} saved · {formatUsd(j.costUsd)}
                    </span>
                  </span>
                  <Badge variant={JOB_STATUS_BADGE[j.status]} className="shrink-0">{JOB_STATUS_LABEL[j.status]}</Badge>
                  <ChevronRight className="hidden size-4 shrink-0 text-muted-foreground sm:block" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="usage-heading" className="mt-6 overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5">
        <h2 id="usage-heading" className="border-b px-4 py-3 font-semibold sm:px-5">Recent Claude calls</h2>
        {usage.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">No calls yet.</p>
        ) : (
          <ul className="divide-y text-sm">
            {usage.map((u) => (
              <li key={u.id} className="grid gap-1 px-4 py-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto] sm:items-center sm:gap-4 sm:px-5">
                <span className="min-w-0">
                  <span className="font-medium">{PURPOSE[u.purpose] ?? u.purpose}</span>{" "}
                  {!u.ok && <Badge variant="destructive">Failed</Badge>}
                  <span className="block truncate text-xs text-muted-foreground">
                    {when.format(new Date(u.createdAt))} · {u.model}
                  </span>
                  {u.error && <span className="block truncate text-xs text-destructive">{u.error}</span>}
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {u.inputTokens.toLocaleString("en-GB")} in · {u.outputTokens.toLocaleString("en-GB")} out
                </span>
                <span className="font-semibold tabular-nums sm:text-right">{formatUsd(u.costUsd)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
