import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ClipboardCheck, ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { getJob, listJobLessons } from "@/services/ai/jobs";
import { listJobQuestions } from "@/services/questions";
import { DIFFICULTY_LABEL, STATUS_BADGE, STATUS_LABEL, TYPE_LABEL, type Difficulty, type QuestionType } from "@/services/questions/types";
import { JobRunner } from "./job-runner";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Generation job" };
// Each batch is one server action; give it time to finish on hosted deployments.
export const maxDuration = 300;

export default async function JobPage({ params }: PageProps<"/admin/ai/jobs/[jobId]">) {
  await requireRole("admin");
  const { jobId } = await params;
  const job = await getJob(jobId);
  if (!job) notFound();
  const [questions, lessons] = await Promise.all([
    job.kind === "questions" ? listJobQuestions(job.id) : Promise.resolve([]),
    job.kind === "lessons" ? listJobLessons(job.id) : Promise.resolve([]),
  ]);
  const p = job.params as { type?: QuestionType; difficulty?: Difficulty; level?: Difficulty; marks?: number; notes?: string | null };
  const plain = (s: string) => s.replace(/[*_`#>|]/g, "").replace(/\s+/g, " ").trim();

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
        <Link href="/admin/ai">
          <ArrowLeft aria-hidden /> AI
        </Link>
      </Button>
      <PageHeader
        title={job.kind === "questions" ? "Question generation" : "Lesson generation"}
        description={[
          `${job.subjectName} · ${job.topicName}${job.subtopicName ? ` · ${job.subtopicName}` : ""}`,
          job.kind === "questions" && p.type ? `${TYPE_LABEL[p.type]}, ${DIFFICULTY_LABEL[p.difficulty ?? "intermediate"]}, ${p.marks} mark${p.marks === 1 ? "" : "s"}` : null,
          job.kind === "lessons" && p.level ? `${DIFFICULTY_LABEL[p.level]} level` : null,
        ]
          .filter(Boolean)
          .join(" — ")}
        actions={
          job.kind === "questions" ? (
            <Button asChild>
              <Link href={`/admin/questions/review?job=${job.id}`}>
                <ClipboardCheck aria-hidden /> Review these questions
              </Link>
            </Button>
          ) : (
            <Button asChild variant="outline">
              <Link href={`/admin/curriculum/topics/${job.topicId}`}>Open topic lessons</Link>
            </Button>
          )
        }
      />
      {p.notes && <p className="-mt-4 mb-6 text-sm text-muted-foreground">Instructions: “{p.notes}”</p>}

      <JobRunner initial={job} />

      <section aria-labelledby="items-heading" className="mt-6 overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5">
        <h2 id="items-heading" className="border-b px-4 py-3 font-semibold sm:px-5">
          {job.kind === "questions" ? `Questions made (${questions.length})` : `Lessons made (${lessons.length})`}
        </h2>
        {job.kind === "questions" ? (
          questions.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">Nothing saved yet.</p>
          ) : (
            <ul className="divide-y">
              {questions.map((q) => (
                <li key={q.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:gap-3 sm:px-5">
                  <Link href={`/admin/questions/${q.id}`} className="min-w-0 flex-1 line-clamp-2 text-sm hover:text-primary hover:underline">
                    {plain(q.stem)}
                  </Link>
                  <Badge variant={STATUS_BADGE[q.status]} className="self-start sm:self-auto">{q.status === "draft" ? "Flagged draft" : STATUS_LABEL[q.status]}</Badge>
                </li>
              ))}
            </ul>
          )
        ) : lessons.length === 0 ? (
          <p className="p-5 text-sm text-muted-foreground">Nothing saved yet.</p>
        ) : (
          <ul className="divide-y">
            {lessons.map((l) => (
              <li key={l.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                <Link href={`/admin/lessons/${l.id}`} className="min-w-0 flex-1 text-sm font-medium hover:text-primary hover:underline">
                  {l.title} <ExternalLink className="inline size-3" aria-hidden />
                </Link>
                <Badge variant={l.status === "published" ? "success" : "outline"}>{l.status === "published" ? "Published" : "Draft"}</Badge>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
