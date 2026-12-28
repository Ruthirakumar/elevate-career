import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { requireRole } from "@/lib/auth/session";
import { subjectTheme } from "@/lib/subject-theme";
import { cn } from "@/lib/utils";
import { listSubjects } from "@/services/curriculum";
import { moveSubject, setSubjectActive } from "./actions";
import { DeleteButton, OrderButtons, SubjectDialog, VisibilityButton } from "./controls";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Curriculum" };

export default async function CurriculumPage() {
  await requireRole("admin");
  const subjects = await listSubjects();

  return (
    <>
      <PageHeader
        title="Curriculum"
        description="Subjects, topics, subtopics and lessons. Changes appear to students straight away."
        actions={<SubjectDialog />}
      />
      <ul className="divide-y rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5">
        {subjects.length === 0 && <li className="p-6 text-sm text-muted-foreground">No subjects yet.</li>}
        {subjects.map((s, i) => {
          const theme = subjectTheme(s.themeKey);
          const Icon = theme.icon;
          return (
            <li key={s.id} className="flex flex-wrap items-center gap-3 p-4 sm:flex-nowrap">
              <OrderButtons id={s.id} action={moveSubject} isFirst={i === 0} isLast={i === subjects.length - 1} name={s.name} />
              <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", theme.softBg, theme.text)}>
                <Icon className="size-5" aria-hidden />
              </span>
              <Link href={`/admin/curriculum/${s.id}`} className="group min-w-0 flex-1">
                <p className="flex items-center gap-2 font-semibold group-hover:text-primary">
                  {s.name}
                  {!s.isActive && <Badge variant="outline">Hidden</Badge>}
                </p>
                <p className="text-sm text-muted-foreground">
                  {s.topicCount} {s.topicCount === 1 ? "topic" : "topics"} · /{s.slug}
                </p>
              </Link>
              <div className="flex items-center">
                <VisibilityButton id={s.id} isActive={s.isActive} action={setSubjectActive} name={s.name} />
                <SubjectDialog subject={s} />
                <DeleteButton id={s.id} name={s.name} kind="subject" />
                <Link
                  href={`/admin/curriculum/${s.id}`}
                  className="ml-1 grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
                  aria-label={`Open ${s.name}`}
                >
                  <ChevronRight className="size-4" aria-hidden />
                </Link>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
