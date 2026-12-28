import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { getTaxonomy } from "@/services/questions";
import type { QuestionDraft } from "@/services/questions/types";
import { QuestionEditor } from "../question-editor";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "New question" };

export default async function NewQuestionPage({ searchParams }: PageProps<"/admin/questions/new">) {
  await requireRole("admin");
  const [taxonomy, sp] = await Promise.all([getTaxonomy(), searchParams]);
  const topicParam = typeof sp.topic === "string" ? sp.topic : "";
  const topicExists = taxonomy.some((s) => s.topics.some((t) => t.id === topicParam));

  const initial: QuestionDraft = {
    topicId: topicExists ? topicParam : "",
    subtopicId: null,
    type: "multiple_choice",
    difficulty: "intermediate",
    stem: "",
    diagramSvg: null,
    acceptedAnswers: [],
    explanation: "",
    marks: 1,
    estimatedSeconds: 60,
    learningObjective: null,
    yearGroup: null,
    options: [],
    tags: [],
  };

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
        <Link href="/admin/questions">
          <ArrowLeft aria-hidden /> Question bank
        </Link>
      </Button>
      <PageHeader
        title="New question"
        description="Write the question, mark the answer and explain it. New questions start as drafts and need review before students see them."
      />
      {taxonomy.length === 0 ? (
        <p className="rounded-2xl bg-white p-6 text-sm shadow-card ring-1 ring-slate-900/5">
          Add a subject and topic in <Link href="/admin/curriculum" className="font-medium text-primary underline">Curriculum</Link> first.
        </p>
      ) : (
        <QuestionEditor initial={initial} taxonomy={taxonomy} />
      )}
    </>
  );
}
