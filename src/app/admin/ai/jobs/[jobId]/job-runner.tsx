"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, Loader2, Pause, Play } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { formatUsd, isActive, JOB_STATUS_BADGE, JOB_STATUS_LABEL, type JobView } from "@/services/ai/job-types";
import { advanceGenerationJob, cancelGenerationJob, resumeGenerationJob } from "../../actions";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Drives a job while this page is open: asks the server for one batch at a
 * time. Leaving the page pauses the job; coming back continues it. A database
 * lease stops two tabs running the same batch.
 */
export function JobRunner({ initial }: { initial: JobView }) {
  const router = useRouter();
  const [job, setJob] = useState(initial);
  const [paused, setPaused] = useState(false);
  const [working, setWorking] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  // A server refresh (after a batch, cancel or resume) brings a newer job; adopt it during render.
  const [seen, setSeen] = useState(initial);
  if (seen !== initial) {
    setSeen(initial);
    setJob(initial);
  }

  const active = isActive(job.status);

  // Restarts only when the job becomes active/inactive or is paused, not on every status update.
  useEffect(() => {
    if (paused || !active) return;
    let stopped = false;
    (async () => {
      while (!stopped) {
        setWorking(true);
        let result;
        try {
          result = await advanceGenerationJob(job.id);
        } catch {
          setWorking(false);
          setNote("Lost contact with the server. Retrying shortly…");
          await sleep(8000);
          continue;
        }
        setWorking(false);
        if (result.job) setJob(result.job);
        setNote(result.state === "busy" ? "Another tab or a previous batch is still working on this job. Waiting…" : result.message ?? null);
        router.refresh();
        if (result.state === "finished" || !result.job || !isActive(result.job.status)) break;
        if (result.state === "busy") await sleep(5000);
      }
    })();
    return () => {
      stopped = true;
    };
  }, [job.id, paused, active, router]);

  const pct = Math.min(100, Math.round((job.producedCount / job.requestedCount) * 100));
  const noun = job.kind === "questions" ? "question" : "lesson";

  return (
    <section aria-labelledby="progress-heading" className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="progress-heading" className="flex items-center gap-2 text-lg font-semibold">
          Progress <Badge variant={JOB_STATUS_BADGE[job.status]}>{JOB_STATUS_LABEL[job.status]}</Badge>
        </h2>
        <div className="flex flex-wrap gap-2">
          {active && (
            <Button type="button" variant="outline" size="sm" onClick={() => setPaused((p) => !p)}>
              {paused ? <><Play aria-hidden /> Continue</> : <><Pause aria-hidden /> Pause</>}
            </Button>
          )}
          {active && (
            <form action={cancelGenerationJob} onSubmit={(e) => { if (!confirm("Cancel this job? What it has made so far is kept.")) e.preventDefault(); }}>
              <input type="hidden" name="id" value={job.id} />
              <Button type="submit" variant="ghost" size="sm" className="text-destructive hover:text-destructive">Cancel job</Button>
            </form>
          )}
          {job.status === "failed" && (
            <form action={resumeGenerationJob}>
              <input type="hidden" name="id" value={job.id} />
              <Button type="submit" size="sm"><Play aria-hidden /> Resume</Button>
            </form>
          )}
        </div>
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2 text-sm">
          <span className="font-medium tabular-nums">
            {job.producedCount} of {job.requestedCount} {noun}s saved
          </span>
          <span className="text-muted-foreground tabular-nums">{pct}%</span>
        </div>
        <Progress value={pct} aria-label={`${pct}% complete`} />
      </div>

      <p role="status" aria-live="polite" className="mt-3 flex min-h-5 items-center gap-2 text-sm text-muted-foreground">
        {active && !paused && working && (
          <><Loader2 className="size-4 animate-spin" aria-hidden /> Claude is writing batch {job.batchesDone + 1}… keep this page open.</>
        )}
        {active && paused && "Paused. Press Continue to carry on."}
        {active && !paused && !working && !note && "Starting the next batch…"}
        {job.status === "completed" && "Finished. Review the results in the review queue."}
        {job.status === "cancelled" && "Cancelled. Anything already saved is kept."}
      </p>
      {(note || job.lastError) && (
        <p className="mt-2 flex gap-2 rounded-lg bg-warning/10 p-3 text-sm text-[#b45309]">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden /> {job.status === "failed" ? job.lastError : note ?? job.lastError}
        </p>
      )}

      <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(job.kind === "questions"
          ? [
              { label: "Passed checks", value: job.validatedCount, tone: "text-success" },
              { label: "Flagged", value: job.flaggedCount, tone: "text-[#b45309]" },
              { label: "Skipped", value: job.skippedCount, tone: "text-muted-foreground" },
              { label: "Cost so far", value: formatUsd(job.costUsd), tone: "" },
            ]
          : [
              { label: "Drafts saved", value: job.producedCount, tone: "text-success" },
              { label: "Failed attempts", value: job.failedBatches, tone: "text-[#b45309]" },
              { label: "Batches", value: job.batchesDone, tone: "text-muted-foreground" },
              { label: "Cost so far", value: formatUsd(job.costUsd), tone: "" },
            ]
        ).map((s) => (
          <div key={s.label} className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-900/5">
            <dt className="text-xs text-muted-foreground">{s.label}</dt>
            <dd className={`mt-0.5 text-xl font-bold tabular-nums ${s.tone}`}>{s.value}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs text-muted-foreground">
        Estimated {formatUsd(job.estimatedCostUsd)} · {job.inputTokens.toLocaleString("en-GB")} input and {job.outputTokens.toLocaleString("en-GB")} output tokens so far.
      </p>
    </section>
  );
}
