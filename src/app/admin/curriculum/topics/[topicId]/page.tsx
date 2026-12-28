import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, Pencil, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/forms/submit-button";
import { requireRole } from "@/lib/auth/session";
import { getTopic } from "@/services/curriculum";
import { createLesson, moveLesson } from "../../actions";
import { OrderButtons, SubtopicEditor } from "../../controls";
import { GenerateLessonsDialog } from "../../generate-lessons";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Topic lessons" };

// Lets the "Generate with Claude" server action finish on hosted deployments.
export const maxDuration = 300;

export default async function TopicAdminPage({ params }: PageProps<"/admin/curriculum/topics/[topicId]">) {
  await requireRole("admin");
  const { topicId } = await params;
  const data = await getTopic({ id: topicId });
  if (!data) notFound();
  const { subject, topic, lessons } = data;
  const subtopicName = new Map(topic.subtopics.map((s) => [s.id, s.name]));

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
        <Link href={`/admin/curriculum/${subject.id}`}>
          <ArrowLeft aria-hidden /> {subject.name}
        </Link>
      </Button>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {topic.name} {!topic.isActive && <Badge variant="outline">Hidden</Badge>}
          </span>
        }
        description="Lessons explain the topic before practice. Only published lessons are shown to students."
        actions={
          <div className="flex flex-wrap gap-2">
            <GenerateLessonsDialog topicId={topic.id} topicName={topic.name} subtopics={topic.subtopics} />
            <form action={createLesson}>
              <input type="hidden" name="topicId" value={topic.id} />
              <SubmitButton pendingText="Creating…">
                <Plus aria-hidden /> New lesson
              </SubmitButton>
            </form>
          </div>
        }
      />

      <section className="mb-6 rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5">
        <h2 className="mb-3 font-semibold">Subtopics</h2>
        <SubtopicEditor topicId={topic.id} subtopics={topic.subtopics} />
      </section>

      <section aria-labelledby="lessons-heading">
        <h2 id="lessons-heading" className="mb-3 font-semibold">
          Lessons
        </h2>
        <ul className="divide-y rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5">
          {lessons.length === 0 && <li className="p-6 text-sm text-muted-foreground">No lessons yet.</li>}
          {lessons.map((l, i) => (
            <li key={l.id} className="flex flex-wrap items-center gap-3 p-4 sm:flex-nowrap">
              <OrderButtons id={l.id} parentId={topic.id} action={moveLesson} isFirst={i === 0} isLast={i === lessons.length - 1} name={l.title} />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {l.title}
                  <Badge variant={l.status === "published" ? "success" : "outline"}>
                    {l.status === "published" ? "Published" : "Draft"}
                  </Badge>
                </p>
                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Clock className="size-3" aria-hidden /> {l.estimatedMinutes} min
                  {l.subtopicId && subtopicName.get(l.subtopicId) && <span>· {subtopicName.get(l.subtopicId)}</span>}
                </p>
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href={`/admin/lessons/${l.id}`}>
                  <Pencil aria-hidden /> Edit
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
