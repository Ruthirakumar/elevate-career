import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Clock, Flag, ListChecks, Save, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { availableMocks } from "@/services/mocks";
import { StartForm } from "./start-form";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Mock exam" };

export default async function MockInstructionsPage({ params }: PageProps<"/student/mocks/[mockId]">) {
  await requireRole("student");
  const { mockId } = await params;
  const mock = (await availableMocks()).find((m) => m.id === mockId);
  if (!mock) notFound();
  if (mock.openAttemptId) redirect(`/student/mocks/attempt/${mock.openAttemptId}`);

  return (
    <div className="mx-auto max-w-2xl">
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4">
        <Link href="/student/mocks"><ArrowLeft aria-hidden /> Mock exams</Link>
      </Button>
      <section className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:p-8">
        <h1 className="text-2xl font-bold sm:text-3xl">{mock.title}</h1>
        <dl className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-900/5">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><ListChecks className="size-4" aria-hidden /> Questions</dt>
            <dd className="text-xl font-bold tabular-nums">{mock.questionCount}</dd>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 ring-1 ring-slate-900/5">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground"><Clock className="size-4" aria-hidden /> Time</dt>
            <dd className="text-xl font-bold tabular-nums">{mock.timeLimitMinutes} min</dd>
          </div>
        </dl>
        {mock.instructions && (
          <div className="mt-5">
            <h2 className="font-semibold">Instructions</h2>
            <p className="mt-1 whitespace-pre-line text-muted-foreground">{mock.instructions}</p>
          </div>
        )}
        <ul className="mt-5 space-y-2 text-sm">
          <li className="flex gap-2"><Timer className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden /> The timer starts when you press Start and keeps going even if you leave the page.</li>
          <li className="flex gap-2"><Save className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden /> Every answer is saved as you go. You can change it until you hand in.</li>
          <li className="flex gap-2"><Flag className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden /> Mark questions for review to come back to them.</li>
        </ul>
        <div className="mt-6">
          <StartForm mockId={mock.id} />
        </div>
      </section>
    </div>
  );
}
