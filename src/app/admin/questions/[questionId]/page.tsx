import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CircleCheck, CopyCheck, History, ShieldCheck, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FormMessage } from "@/components/forms/form-field";
import { requireRole } from "@/lib/auth/session";
import { findSimilarQuestions, getQuestion, getTaxonomy } from "@/services/questions";
import { checkQuestion } from "@/services/questions/checks";
import { STATUS_BADGE, STATUS_LABEL, type QuestionReview } from "@/services/questions/types";
import { QuestionEditor } from "../question-editor";
import { StatusPanel } from "../status-panel";
import { ValidationPanel } from "@/components/quiz/validation-panel";
import { RegenerateForm } from "./regenerate-form";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Edit question" };
// Regenerate calls Claude from a server action on this page.
export const maxDuration = 300;

const NO_REGENERATE = new Set(["approved", "published", "archived"]);

const ACTION_LABEL: Record<string, string> = {
  create: "Created",
  edit: "Edited",
  validate: "Passed AI validation",
  submit: "Submitted for review",
  approve: "Approved",
  reject: "Rejected",
  publish: "Published",
  unpublish: "Unpublished",
  archive: "Archived",
  restore: "Restored to draft",
  return_to_draft: "Returned to draft",
};

const dateTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" });

function HistoryItem({ r }: { r: QuestionReview }) {
  return (
    <li className="flex gap-3 py-2.5 text-sm">
      <span className="mt-1.5 size-2 shrink-0 rounded-full bg-slate-300" aria-hidden />
      <div className="min-w-0">
        <p>
          <span className="font-medium">{ACTION_LABEL[r.action] ?? r.action}</span>
          {r.fromStatus && r.fromStatus !== r.toStatus && (
            <span className="text-muted-foreground">
              {" "}
              · {STATUS_LABEL[r.fromStatus]} → {STATUS_LABEL[r.toStatus]}
            </span>
          )}
        </p>
        <p className="text-xs text-muted-foreground">
          {r.reviewerName ?? "System"} · {dateTime.format(new Date(r.createdAt))}
        </p>
        {r.note && <p className="mt-1 rounded-lg bg-muted px-2.5 py-1.5 text-xs">{r.note}</p>}
      </div>
    </li>
  );
}

export default async function QuestionPage({ params, searchParams }: PageProps<"/admin/questions/[questionId]">) {
  await requireRole("admin");
  const [{ questionId }, sp] = await Promise.all([params, searchParams]);
  const question = await getQuestion(questionId);
  if (!question) notFound();

  const [taxonomy, similar] = await Promise.all([
    getTaxonomy(),
    question.status === "archived" || question.status === "rejected"
      ? Promise.resolve([])
      : findSimilarQuestions(question.topicId, question.stem, question.id),
  ]);
  const { blocking } = checkQuestion(question);

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
        <Link href="/admin/questions">
          <ArrowLeft aria-hidden /> Question bank
        </Link>
      </Button>
      <PageHeader
        title={
          <span className="flex flex-wrap items-center gap-3">
            Edit question
            <Badge variant={STATUS_BADGE[question.status]}>{STATUS_LABEL[question.status]}</Badge>
            {question.source === "ai" && (
              <Badge variant="purple" className="gap-1">
                <Sparkles className="size-3" aria-hidden /> AI-generated
              </Badge>
            )}
          </span>
        }
        description={`${question.subjectName} · ${question.topicName}${question.subtopicName ? ` · ${question.subtopicName}` : ""}`}
      />

      {sp.created === "1" && (
        <p role="status" className="mb-4 flex items-center gap-2 rounded-xl bg-success/10 px-4 py-3 text-sm font-medium text-success">
          <CircleCheck className="size-4" aria-hidden /> Question created.
        </p>
      )}
      {sp.error === "delete" && (
        <div className="mb-4">
          <FormMessage>Only draft questions can be deleted. Archive it instead.</FormMessage>
        </div>
      )}

      <div className="mb-6 grid gap-4 lg:grid-cols-2">
        <StatusPanel id={question.id} status={question.status} blockingCount={blocking.length} />

        <section aria-labelledby="similar-heading" className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5">
          <h2 id="similar-heading" className="mb-3 flex items-center gap-2 font-semibold">
            <CopyCheck className="size-4 text-muted-foreground" aria-hidden /> Possible duplicates
          </h2>
          {similar.length === 0 ? (
            <p className="text-sm text-muted-foreground">No similar questions in this topic.</p>
          ) : (
            <ul className="space-y-2">
              {similar.map((s) => (
                <li key={s.id} className="flex items-start justify-between gap-3 text-sm">
                  <Link href={`/admin/questions/${s.id}`} className="line-clamp-2 hover:text-primary hover:underline">
                    {s.stem}
                  </Link>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {Math.round(s.similarity * 100)}% · {STATUS_LABEL[s.status]}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {question.source === "ai" && (question.validation || !NO_REGENERATE.has(question.status)) && (
        <section aria-labelledby="checks-heading" className="mb-6 grid gap-5 rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="min-w-0">
            <h2 id="checks-heading" className="mb-3 flex items-center gap-2 font-semibold">
              <ShieldCheck className="size-4 text-muted-foreground" aria-hidden /> Automatic checks
            </h2>
            {question.validation ? (
              <ValidationPanel validation={question.validation} />
            ) : (
              <p className="text-sm text-muted-foreground">No checks recorded for this question.</p>
            )}
            {question.generationJobId && (
              <Link href={`/admin/ai/jobs/${question.generationJobId}`} className="mt-3 inline-block text-sm text-primary underline-offset-2 hover:underline">
                View the generation job
              </Link>
            )}
          </div>
          {!NO_REGENERATE.has(question.status) && (
            <div className="min-w-0 md:border-l md:pl-5">
              <RegenerateForm id={question.id} />
            </div>
          )}
        </section>
      )}

      <QuestionEditor key={question.updatedAt} initial={question} taxonomy={taxonomy} status={question.status} />

      <section aria-labelledby="history-heading" className="mt-8 rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5">
        <h2 id="history-heading" className="mb-2 flex items-center gap-2 font-semibold">
          <History className="size-4 text-muted-foreground" aria-hidden /> History
        </h2>
        <ol className="divide-y">
          {question.reviews.map((r) => (
            <HistoryItem key={r.id} r={r} />
          ))}
        </ol>
      </section>
    </>
  );
}
