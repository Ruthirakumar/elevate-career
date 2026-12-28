import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Markdown } from "@/components/learning/markdown";
import { requireRole } from "@/lib/auth/session";
import { subjectTheme } from "@/lib/subject-theme";
import { cn } from "@/lib/utils";
import { getLesson } from "@/services/curriculum";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Lesson" };

export default async function StudentLessonPage({ params }: PageProps<"/student/lessons/[lessonId]">) {
  await requireRole("student");
  const { lessonId } = await params;
  // RLS returns only published lessons in visible topics.
  const lesson = await getLesson(lessonId);
  if (!lesson) notFound();
  const theme = subjectTheme(lesson.subject.themeKey);
  const backHref = `/student/subjects/${lesson.subject.slug}/${lesson.topic.slug}`;

  return (
    <article className="mx-auto max-w-3xl">
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4">
        <Link href={backHref}>
          <ArrowLeft aria-hidden /> {lesson.topic.name}
        </Link>
      </Button>
      <header className="mb-6">
        <p className={cn("text-sm font-semibold", theme.text)}>
          {lesson.subject.name} · {lesson.topic.name}
          {lesson.subtopicName && ` · ${lesson.subtopicName}`}
        </p>
        <h1 className="mt-1 text-3xl font-bold">{lesson.title}</h1>
        {lesson.summary && <p className="mt-2 text-lg text-muted-foreground">{lesson.summary}</p>}
        <p className="mt-3 flex items-center gap-1.5 text-sm text-muted-foreground">
          <Clock className="size-4" aria-hidden /> {lesson.estimatedMinutes} min read
        </p>
      </header>
      <div className="rounded-3xl bg-white p-6 shadow-card ring-1 ring-slate-900/5 sm:p-10">
        <Markdown>{lesson.bodyMd}</Markdown>
      </div>
      <div className="mt-8 flex justify-between">
        <Button asChild variant="outline">
          <Link href={backHref}>
            <ArrowLeft aria-hidden /> Back to {lesson.topic.name}
          </Link>
        </Button>
      </div>
    </article>
  );
}
