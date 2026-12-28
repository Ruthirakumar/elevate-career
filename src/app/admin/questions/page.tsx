import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, ChevronLeft, ChevronRight, ClipboardCheck, Plus, Search, Sparkles } from "lucide-react";
import { cn } from "cn";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireRole } from "@/lib/auth/session";
import { questionFiltersSchema, type QuestionFilters } from "@/lib/validations/question";
import { countByStatus, getTaxonomy, listQuestions, reviewQueueCount } from "@/services/questions";
import {
  DIFFICULTIES,
  DIFFICULTY_LABEL,
  QUESTION_STATUSES,
  QUESTION_TYPES,
  STATUS_LABEL,
  TYPE_LABEL,
} from "@/services/questions/types";
import { QuestionList } from "./question-list";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Question bank" };

const SELECT_CLS =
  "h-10 rounded-xl border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

function href(f: QuestionFilters, patch: Partial<QuestionFilters>) {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...f, ...patch })) if (v !== undefined && v !== "" && v !== 1) params.set(k, String(v));
  const qs = params.toString();
  return `/admin/questions${qs ? `?${qs}` : ""}`;
}

export default async function QuestionBankPage({ searchParams }: PageProps<"/admin/questions">) {
  await requireRole("admin");
  const raw = await searchParams;
  const filters = questionFiltersSchema.parse(
    Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v || undefined])),
  );

  const [{ items, total, page, pageSize }, counts, taxonomy, toReview] = await Promise.all([
    listQuestions(filters),
    countByStatus(filters),
    getTaxonomy(),
    reviewQueueCount(),
  ]);
  const allCount = Object.values(counts).reduce((a, b) => a + b, 0);
  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <>
      <PageHeader
        title="Question bank"
        description="Every question students practise comes from here. Questions are reviewed once and reused by every student."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link href="/admin/questions/review">
                <ClipboardCheck aria-hidden /> Review queue
                {toReview > 0 && (
                  <span className="rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground tabular-nums">{toReview}</span>
                )}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/admin/questions/generate">
                <Sparkles aria-hidden /> Generate with Claude
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link href="/admin/questions/inventory">
                <BarChart3 aria-hidden /> Coverage
              </Link>
            </Button>
            <Button asChild>
              <Link href="/admin/questions/new">
                <Plus aria-hidden /> New question
              </Link>
            </Button>
          </div>
        }
      />

      <form method="get" className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))_auto]" role="search" aria-label="Filter questions">
        {filters.status && <input type="hidden" name="status" value={filters.status} />}
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input name="q" defaultValue={filters.q ?? ""} placeholder="Search question text…" aria-label="Search question text" className="h-10 pl-9" />
        </div>
        <select name="subject" defaultValue={filters.subject ?? ""} aria-label="Subject" className={SELECT_CLS}>
          <option value="">All subjects</option>
          {taxonomy.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select name="topic" defaultValue={filters.topic ?? ""} aria-label="Topic" className={SELECT_CLS}>
          <option value="">All topics</option>
          {taxonomy.map((s) => (
            <optgroup key={s.id} label={s.name}>
              {s.topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <select name="difficulty" defaultValue={filters.difficulty ?? ""} aria-label="Difficulty" className={SELECT_CLS}>
          <option value="">Any difficulty</option>
          {DIFFICULTIES.map((d) => (
            <option key={d} value={d}>
              {DIFFICULTY_LABEL[d]}
            </option>
          ))}
        </select>
        <select name="type" defaultValue={filters.type ?? ""} aria-label="Question type" className={SELECT_CLS}>
          <option value="">Any type</option>
          {QUESTION_TYPES.map((t) => (
            <option key={t} value={t}>
              {TYPE_LABEL[t]}
            </option>
          ))}
        </select>
        <Button type="submit" variant="secondary" className="h-10">
          Apply
        </Button>
      </form>

      <nav aria-label="Filter by status" className="-mx-1 mb-4 flex gap-1 overflow-x-auto px-1 pb-1">
        {[undefined, ...QUESTION_STATUSES].map((s) => {
          const active = filters.status === s;
          const n = s ? counts[s] : allCount;
          return (
            <Link
              key={s ?? "all"}
              href={href(filters, { status: s, page: undefined })}
              aria-current={active ? "page" : undefined}
              className={cn(
                "shrink-0 rounded-full px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
                active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {s ? STATUS_LABEL[s] : "All"} <span className={cn("ml-1 tabular-nums", active ? "opacity-90" : "opacity-70")}>{n}</span>
            </Link>
          );
        })}
      </nav>

      <QuestionList key={JSON.stringify(filters)} items={items} />

      <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
        <p>
          {total === 0 ? "No questions" : `Showing ${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, total)} of ${total}`}
        </p>
        {pages > 1 && (
          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm" aria-disabled={page <= 1} className={cn(page <= 1 && "pointer-events-none opacity-50")}>
              <Link href={href(filters, { page: page - 1 })}>
                <ChevronLeft aria-hidden /> Previous
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm" aria-disabled={page >= pages} className={cn(page >= pages && "pointer-events-none opacity-50")}>
              <Link href={href(filters, { page: page + 1 })}>
                Next <ChevronRight aria-hidden />
              </Link>
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
