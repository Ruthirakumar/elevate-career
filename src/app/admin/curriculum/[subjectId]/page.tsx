import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BookOpen } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { getSubjectWithTopics } from "@/services/curriculum";
import { moveTopic, setTopicActive } from "../actions";
import { DeleteButton, OrderButtons, SubtopicEditor, TopicDialog, VisibilityButton } from "../controls";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Subject" };

export default async function SubjectAdminPage({ params }: PageProps<"/admin/curriculum/[subjectId]">) {
  await requireRole("admin");
  const { subjectId } = await params;
  const data = await getSubjectWithTopics({ id: subjectId });
  if (!data) notFound();
  const { subject, topics } = data;

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
        <Link href="/admin/curriculum">
          <ArrowLeft aria-hidden /> Curriculum
        </Link>
      </Button>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {subject.name} {!subject.isActive && <Badge variant="outline">Hidden</Badge>}
          </span>
        }
        description={subject.description ?? "Topics in this subject."}
        actions={<TopicDialog subjectId={subject.id} />}
      />

      <ul className="space-y-3">
        {topics.length === 0 && (
          <li className="rounded-2xl border border-dashed border-slate-300 p-6 text-sm text-muted-foreground">
            No topics yet. Add one to get started.
          </li>
        )}
        {topics.map((t, i) => (
          <li key={t.id} className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-slate-900/5">
            <div className="flex flex-wrap items-center gap-3 sm:flex-nowrap">
              <OrderButtons id={t.id} parentId={subject.id} action={moveTopic} isFirst={i === 0} isLast={i === topics.length - 1} name={t.name} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 font-semibold">
                  {t.name}
                  {!t.isActive && <Badge variant="outline">Hidden</Badge>}
                </p>
                {t.description && <p className="text-sm text-muted-foreground">{t.description}</p>}
              </div>
              <Button asChild variant="outline" size="sm">
                <Link href={`/admin/curriculum/topics/${t.id}`}>
                  <BookOpen aria-hidden /> Lessons ({t.publishedLessonCount}/{t.lessonCount})
                </Link>
              </Button>
              <div className="flex items-center">
                <VisibilityButton id={t.id} isActive={t.isActive} action={setTopicActive} name={t.name} />
                <TopicDialog subjectId={subject.id} topic={t} />
                <DeleteButton id={t.id} name={t.name} kind="topic" />
              </div>
            </div>
            <div className="mt-3 border-t pt-3 sm:pl-[4.75rem]">
              <SubtopicEditor topicId={t.id} subtopics={t.subtopics} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
