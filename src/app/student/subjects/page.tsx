import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { requireRole } from "@/lib/auth/session";
import { subjectTheme } from "@/lib/subject-theme";
import { cn } from "@/lib/utils";
import { listSubjects } from "@/services/curriculum";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Subjects" };

export default async function StudentSubjectsPage() {
  await requireRole("student");
  const subjects = await listSubjects();

  return (
    <>
      <PageHeader title="Subjects" description="Pick a subject to see its topics and lessons." />
      {subjects.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-muted-foreground">
          No subjects are available yet.
        </p>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2">
          {subjects.map((s) => {
            const theme = subjectTheme(s.themeKey);
            const Icon = theme.icon;
            return (
              <li key={s.id}>
                <Link
                  href={`/student/subjects/${s.slug}`}
                  className="group flex h-full items-start gap-4 rounded-2xl bg-white p-6 shadow-card ring-1 ring-slate-900/5 transition hover:-translate-y-0.5 hover:shadow-card-hover"
                >
                  <span className={cn("flex size-14 shrink-0 items-center justify-center rounded-2xl", theme.softBg, theme.text)}>
                    <Icon className="size-7" aria-hidden />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-semibold group-hover:text-primary">{s.name}</span>
                    {s.description && <span className="mt-1 block text-sm text-muted-foreground">{s.description}</span>}
                    <span className={cn("mt-3 inline-flex items-center gap-1 text-sm font-medium", theme.text)}>
                      {s.topicCount} {s.topicCount === 1 ? "topic" : "topics"} <ArrowRight className="size-4" aria-hidden />
                    </span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
