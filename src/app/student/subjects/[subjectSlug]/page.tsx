import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, BookOpen, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { subjectTheme } from "@/lib/subject-theme";
import { cn } from "@/lib/utils";
import { getSubjectWithTopics } from "@/services/curriculum";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Topics" };

export default async function StudentSubjectPage({ params }: PageProps<"/student/subjects/[subjectSlug]">) {
  await requireRole("student");
  const { subjectSlug } = await params;
  const data = await getSubjectWithTopics({ slug: subjectSlug });
  if (!data) notFound();
  const { subject, topics } = data;
  const theme = subjectTheme(subject.themeKey);
  const Icon = theme.icon;

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4">
        <Link href="/student/subjects">
          <ArrowLeft aria-hidden /> All subjects
        </Link>
      </Button>
      <div className="mb-8 flex items-center gap-4">
        <span className={cn("flex size-14 items-center justify-center rounded-2xl", theme.softBg, theme.text)}>
          <Icon className="size-7" aria-hidden />
        </span>
        <div>
          <h1 className="text-2xl font-bold sm:text-3xl">{subject.name}</h1>
          {subject.description && <p className="text-muted-foreground">{subject.description}</p>}
        </div>
      </div>

      {topics.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-muted-foreground">
          Topics for this subject are coming soon.
        </p>
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {topics.map((t) => (
            <li key={t.id}>
              <Link
                href={`/student/subjects/${subject.slug}/${t.slug}`}
                className="group flex h-full items-center gap-4 rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 transition hover:shadow-card-hover"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold group-hover:text-primary">{t.name}</p>
                  {t.subtopics.length > 0 && (
                    <p className="mt-1 truncate text-sm text-muted-foreground">{t.subtopics.map((s) => s.name).join(" · ")}</p>
                  )}
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
                    <BookOpen className="size-3.5" aria-hidden />
                    {t.publishedLessonCount === 0
                      ? "Lessons coming soon"
                      : `${t.publishedLessonCount} ${t.publishedLessonCount === 1 ? "lesson" : "lessons"}`}
                  </p>
                </div>
                <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
