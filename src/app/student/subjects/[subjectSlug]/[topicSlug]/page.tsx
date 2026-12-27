import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Clock, PenLine } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { subjectTheme } from "@/lib/subject-theme";
import { cn } from "@/lib/utils";
import { getTopic } from "@/services/curriculum";

export const metadata: Metadata = { title: "Topic" };

export default async function StudentTopicPage({ params }: PageProps<"/student/subjects/[subjectSlug]/[topicSlug]">) {
  await requireRole("student");
  const { subjectSlug, topicSlug } = await params;
  const data = await getTopic({ subjectSlug, topicSlug });
  if (!data) notFound();
  const { subject, topic, lessons } = data;
  const theme = subjectTheme(subject.themeKey);
  const subtopicName = new Map(topic.subtopics.map((s) => [s.id, s.name]));

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4">
        <Link href={`/student/subjects/${subject.slug}`}>
          <ArrowLeft aria-hidden /> {subject.name}
        </Link>
      </Button>
      <p className={cn("text-sm font-semibold", theme.text)}>{subject.name}</p>
      <h1 className="text-2xl font-bold sm:text-3xl">{topic.name}</h1>
      {topic.description && <p className="mt-1 text-muted-foreground">{topic.description}</p>}

      <section aria-labelledby="lessons-heading" className="mt-8">
        <h2 id="lessons-heading" className="mb-3 text-lg font-semibold">
          Lessons
        </h2>
        {lessons.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-slate-300 p-6 text-muted-foreground">
            Lessons for this topic are coming soon.
          </p>
        ) : (
          <ol className="space-y-3">
            {lessons.map((l, i) => (
              <li key={l.id}>
                <Link
                  href={`/student/lessons/${l.id}`}
                  className="group flex items-center gap-4 rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 transition hover:shadow-card-hover"
                >
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl font-bold", theme.softBg, theme.text)}>
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold group-hover:text-primary">{l.title}</span>
                    {l.summary && <span className="block text-sm text-muted-foreground">{l.summary}</span>}
                    <span className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
                      <Clock className="size-3" aria-hidden /> {l.estimatedMinutes} min read
                      {l.subtopicId && subtopicName.get(l.subtopicId) && <span>· {subtopicName.get(l.subtopicId)}</span>}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="mt-8 flex items-center gap-4 rounded-2xl border border-dashed border-slate-300 p-5">
        <PenLine className="size-6 shrink-0 text-brand-purple" aria-hidden />
        <div className="flex-1">
          <p className="font-medium">Practice questions</p>
          <p className="text-sm text-muted-foreground">Quizzes for this topic open soon.</p>
        </div>
        <Badge variant="warning">Coming soon</Badge>
      </section>
    </>
  );
}
