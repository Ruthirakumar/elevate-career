import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { getLesson, getTopic } from "@/services/curriculum";
import { LessonEditor } from "./lesson-editor";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Edit lesson" };

export default async function LessonEditPage({ params }: PageProps<"/admin/lessons/[lessonId]">) {
  await requireRole("admin");
  const { lessonId } = await params;
  const lesson = await getLesson(lessonId);
  if (!lesson) notFound();
  const topicData = await getTopic({ id: lesson.topic.id });

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
        <Link href={`/admin/curriculum/topics/${lesson.topic.id}`}>
          <ArrowLeft aria-hidden /> {lesson.subject.name} · {lesson.topic.name}
        </Link>
      </Button>
      <LessonEditor lesson={lesson} subtopics={topicData?.topic.subtopics ?? []} />
    </>
  );
}
