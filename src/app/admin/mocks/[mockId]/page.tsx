import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Search } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { FormMessage } from "@/components/forms/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireRole } from "@/lib/auth/session";
import { getMock, listPickableQuestions } from "@/services/mocks";
import { MOCK_STATUS_BADGE, MOCK_STATUS_LABEL } from "@/services/mocks/types";
import { getTaxonomy } from "@/services/questions";
import { DIFFICULTIES, DIFFICULTY_LABEL, type Difficulty } from "@/services/questions/types";
import { MockForm } from "../mock-form";
import { Paper, Picker } from "./paper";
import { StatusActions } from "./status-actions";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Mock exam" };

const UUID = /^[0-9a-f-]{36}$/i;
const SELECT_CLS =
  "h-10 w-full rounded-xl border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
const str = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

export default async function MockPage({ params, searchParams }: PageProps<"/admin/mocks/[mockId]">) {
  await requireRole("admin");
  const [{ mockId }, sp] = await Promise.all([params, searchParams]);
  if (!UUID.test(mockId)) notFound();
  const mock = await getMock(mockId);
  if (!mock) notFound();

  const filters = {
    subject: UUID.test(str(sp.subject) ?? "") ? str(sp.subject) : undefined,
    topic: UUID.test(str(sp.topic) ?? "") ? str(sp.topic) : undefined,
    difficulty: DIFFICULTIES.includes(str(sp.difficulty) as Difficulty) ? (str(sp.difficulty) as Difficulty) : undefined,
    q: str(sp.q)?.trim().slice(0, 100) || undefined,
  };
  const editable = mock.status === "draft";
  const [taxonomy, pickable] = await Promise.all([
    getTaxonomy(),
    editable ? listPickableQuestions(filters, mock.questions.map((q) => q.id)) : Promise.resolve([]),
  ]);
  const topics = taxonomy.find((s) => s.id === filters.subject)?.topics ?? taxonomy.flatMap((s) => s.topics);
  const marks = mock.questions.reduce((a, q) => a + q.marks, 0);
  const bySubject = Object.entries(
    mock.questions.reduce<Record<string, number>>((acc, q) => ({ ...acc, [q.subjectName]: (acc[q.subjectName] ?? 0) + 1 }), {}),
  );

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
        <Link href="/admin/mocks"><ArrowLeft aria-hidden /> Mock exams</Link>
      </Button>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">{mock.title}<Badge variant={MOCK_STATUS_BADGE[mock.status]}>{MOCK_STATUS_LABEL[mock.status]}</Badge></span>}
        description={`${mock.questions.length} questions · ${marks} marks · ${mock.timeLimitMinutes} minutes · ${mock.sittings} sitting${mock.sittings === 1 ? "" : "s"}`}
      />
      {sp.error === "delete" && <div className="mb-4"><FormMessage>This mock can&apos;t be deleted. Archive it instead.</FormMessage></div>}

      <div className="mb-6 grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <section aria-labelledby="details-heading" className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:p-6">
          <h2 id="details-heading" className="mb-4 font-semibold">Details</h2>
          <MockForm mock={mock} />
        </section>
        <section aria-labelledby="status-heading" className="self-start rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:p-6">
          <h2 id="status-heading" className="mb-4 font-semibold">Status</h2>
          <StatusActions id={mock.id} status={mock.status} questionCount={mock.questions.length} sittings={mock.sittings} />
          {bySubject.length > 0 && (
            <dl className="mt-5 space-y-1 border-t pt-4 text-sm">
              {bySubject.map(([name, n]) => (
                <div key={name} className="flex justify-between gap-2"><dt className="text-muted-foreground">{name}</dt><dd className="tabular-nums">{n}</dd></div>
              ))}
            </dl>
          )}
        </section>
      </div>

      <section aria-labelledby="paper-heading" className="mb-6 overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5">
        <h2 id="paper-heading" className="border-b px-4 py-3 font-semibold sm:px-5">The paper ({mock.questions.length})</h2>
        <Paper mockId={mock.id} questions={mock.questions} editable={editable} />
      </section>

      {editable && (
        <section aria-labelledby="add-heading" className="overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5">
          <h2 id="add-heading" className="border-b px-4 py-3 font-semibold sm:px-5">Add approved questions</h2>
          <form method="get" role="search" aria-label="Filter questions" className="grid gap-2 border-b p-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]">
            <div className="relative sm:col-span-2 lg:col-span-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input name="q" defaultValue={filters.q ?? ""} placeholder="Search question text…" aria-label="Search question text" className="h-10 pl-9" />
            </div>
            <select name="subject" defaultValue={filters.subject ?? ""} aria-label="Subject" className={SELECT_CLS}>
              <option value="">All subjects</option>
              {taxonomy.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <select name="topic" defaultValue={filters.topic ?? ""} aria-label="Topic" className={SELECT_CLS}>
              <option value="">All topics</option>
              {topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
            <select name="difficulty" defaultValue={filters.difficulty ?? ""} aria-label="Difficulty" className={SELECT_CLS}>
              <option value="">Any difficulty</option>
              {DIFFICULTIES.map((d) => <option key={d} value={d}>{DIFFICULTY_LABEL[d]}</option>)}
            </select>
            <Button type="submit" variant="secondary" className="h-10">Filter</Button>
          </form>
          <Picker mockId={mock.id} questions={pickable} />
        </section>
      )}
    </>
  );
}
