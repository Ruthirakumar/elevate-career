import type { Metadata } from "next";
import Link from "next/link";
import { NotConnected } from "@/components/dashboard/not-connected";
import { ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { requireRole } from "@/lib/auth/session";
import { subjectTheme } from "@/lib/subject-theme";
import { cn } from "@/lib/utils";
import { listAttempts, listPracticeSubjects, practiceCounts } from "@/services/quizzes";
import { AttemptList } from "./attempt-list";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Practice" };

export default async function PracticePage() {
  const user = await requireRole("student");
  const [subjects, counts, attempts] = await Promise.all([listPracticeSubjects(), practiceCounts(), listAttempts(user.id, 8)]);
  if (attempts === null) {
    return (
      <>
        <PageHeader title="Practice" description="Pick a topic, answer questions, and see how you did straight away." />
        <NotConnected what="Practice" migration="0006" />
      </>
    );
  }
  const anyReady = [...counts.values()].some((c) => c.total > 0);

  return (
    <>
      <PageHeader title="Practice" description="Pick a topic, answer questions, and see how you did straight away." />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          {!anyReady && (
            <p className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-muted-foreground">
              Practice questions are being prepared. Check back soon!
            </p>
          )}
          {subjects.map((s) => {
            const theme = subjectTheme(s.themeKey);
            const Icon = theme.icon;
            const ready = s.topics.filter((t) => (counts.get(t.id)?.total ?? 0) > 0);
            if (!ready.length) return null;
            return (
              <section key={s.id} aria-labelledby={`subj-${s.id}`}>
                <h2 id={`subj-${s.id}`} className="mb-3 flex items-center gap-2 text-lg font-semibold">
                  <span className={cn("grid size-8 place-items-center rounded-lg", theme.softBg, theme.text)} aria-hidden>
                    <Icon className="size-4" />
                  </span>
                  {s.name}
                </h2>
                <ul className="grid gap-3 sm:grid-cols-2">
                  {ready.map((t) => (
                    <li key={t.id}>
                      <Link
                        href={`/student/practice/topic/${t.id}`}
                        className="group flex h-full items-center gap-3 rounded-2xl bg-white p-4 shadow-card ring-1 ring-slate-900/5 transition hover:shadow-card-hover"
                      >
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold group-hover:text-primary">{t.name}</span>
                          <span className="block text-sm text-muted-foreground">{counts.get(t.id)?.total} questions</span>
                        </span>
                        <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>

        <aside aria-labelledby="recent-heading" className="self-start overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5 lg:sticky lg:top-24">
          <h2 id="recent-heading" className="border-b px-4 py-3 font-semibold sm:px-5">Your recent practice</h2>
          {attempts.length === 0 ? (
            <p className="p-5 text-sm text-muted-foreground">Nothing yet. Your sessions will appear here.</p>
          ) : (
            <AttemptList attempts={attempts} />
          )}
        </aside>
      </div>
    </>
  );
}
