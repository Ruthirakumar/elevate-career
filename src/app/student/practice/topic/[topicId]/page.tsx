import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { subjectTheme } from "@/lib/subject-theme";
import { cn } from "@/lib/utils";
import { getTopic } from "@/services/curriculum";
import { practiceCounts } from "@/services/quizzes";
import { SetupForm } from "./setup-form";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Start practice" };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function PracticeTopicPage({ params }: PageProps<"/student/practice/topic/[topicId]">) {
  await requireRole("student");
  const { topicId } = await params;
  if (!UUID.test(topicId)) notFound();
  const [data, counts] = await Promise.all([getTopic({ id: topicId }), practiceCounts()]);
  if (!data || !data.topic.isActive) notFound();
  const { subject, topic } = data;
  const theme = subjectTheme(subject.themeKey);
  const c = counts.get(topic.id);

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4">
        <Link href="/student/practice"><ArrowLeft aria-hidden /> Practice</Link>
      </Button>
      <p className={cn("text-sm font-semibold", theme.text)}>{subject.name}</p>
      <h1 className="text-2xl font-bold sm:text-3xl">{topic.name}</h1>
      {topic.description && <p className="mt-1 text-muted-foreground">{topic.description}</p>}

      <section className="mt-6 rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:p-6">
        {c && c.total > 0 ? (
          <SetupForm
            topicId={topic.id}
            subtopics={topic.subtopics.filter((s) => s.isActive).map((s) => ({ id: s.id, name: s.name }))}
            total={c.total}
            byDifficulty={c.byDifficulty}
          />
        ) : (
          <p className="text-muted-foreground">Questions for this topic are coming soon.</p>
        )}
      </section>

      {data.lessons.length > 0 && (
        <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
          <BookOpen className="size-4" aria-hidden />
          Want a refresher first?{" "}
          <Link href={`/student/subjects/${subject.slug}/${topic.slug}`} className="font-medium text-primary underline-offset-2 hover:underline">
            Read the lessons
          </Link>
        </p>
      )}
    </>
  );
}
