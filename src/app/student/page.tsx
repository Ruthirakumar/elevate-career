import type { Metadata } from "next";
import { Flame, Rocket } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { requireRole } from "@/lib/auth/session";
import { SUBJECT_THEMES } from "@/lib/subject-theme";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "My learning" };

const SUBJECTS = [
  { name: "Mathematics", theme: SUBJECT_THEMES.maths },
  { name: "English", theme: SUBJECT_THEMES.english },
  { name: "Verbal Reasoning", theme: SUBJECT_THEMES.verbal },
  { name: "Non-Verbal Reasoning", theme: SUBJECT_THEMES.nonverbal },
];

export default async function StudentHome() {
  const user = await requireRole("student");

  return (
    <>
      <section className="bg-brand-gradient relative overflow-hidden rounded-3xl p-6 text-white sm:p-8">
        <div aria-hidden className="absolute -top-16 -right-10 size-56 rounded-full bg-white/10" />
        <p className="text-white/80">Welcome to Elevate</p>
        <h1 className="mt-1 text-3xl font-bold sm:text-4xl">Hello, {user.displayName}!</h1>
        <p className="mt-3 flex items-center gap-2 text-white/90">
          <Flame className="size-5 text-amber-300" aria-hidden />
          Your learning streak starts with your first practice.
        </p>
      </section>

      <section aria-labelledby="subjects-heading" className="mt-10">
        <div className="mb-4 flex items-center gap-3">
          <h2 id="subjects-heading" className="text-lg font-semibold">
            Your subjects
          </h2>
          <Badge variant="warning">Practice opens soon</Badge>
        </div>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {SUBJECTS.map(({ name, theme }) => {
            const Icon = theme.icon;
            return (
              <li key={name} className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5">
                <span className={cn("flex size-11 items-center justify-center rounded-xl", theme.softBg, theme.text)}>
                  <Icon className="size-5" aria-hidden />
                </span>
                <p className="mt-4 font-semibold">{name}</p>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="mt-10 flex items-start gap-4 rounded-2xl border border-dashed border-slate-300 p-6">
        <Rocket className="size-6 shrink-0 text-brand-purple" aria-hidden />
        <p className="text-muted-foreground">
          Lessons, practice quizzes and mock exams are being added. You&apos;ll see them here as soon
          as they&apos;re ready.
        </p>
      </div>
    </>
  );
}
