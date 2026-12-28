import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowLeft, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { getInventory } from "@/services/questions";
import { LOW_COVERAGE_THRESHOLD, type InventoryRow } from "@/services/questions/types";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Question coverage" };

export default async function InventoryPage() {
  await requireRole("admin");
  const rows = await getInventory();

  const bySubject = new Map<string, { name: string; rows: InventoryRow[] }>();
  for (const r of rows) {
    const s = bySubject.get(r.subjectId) ?? { name: r.subjectName, rows: [] };
    s.rows.push(r);
    bySubject.set(r.subjectId, s);
  }
  const live = rows.filter((r) => r.isActive);
  const totalPublished = live.reduce((a, r) => a + r.published, 0);
  const lowTopics = live.filter((r) => r.published < LOW_COVERAGE_THRESHOLD).length;
  const awaiting = rows.reduce((a, r) => a + r.inReview + r.approved, 0);

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
        <Link href="/admin/questions">
          <ArrowLeft aria-hidden /> Question bank
        </Link>
      </Button>
      <PageHeader
        title="Question coverage"
        description={`Published questions per topic. Topics with fewer than ${LOW_COVERAGE_THRESHOLD} need more content.`}
      />

      <dl className="mb-6 grid gap-3 sm:grid-cols-3">
        {[
          { label: "Published questions", value: totalPublished },
          { label: "Topics with low coverage", value: `${lowTopics} of ${live.length}` },
          { label: "Waiting for review or publishing", value: awaiting },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl bg-white p-4 shadow-card ring-1 ring-slate-900/5">
            <dt className="text-sm text-muted-foreground">{s.label}</dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums">{s.value}</dd>
          </div>
        ))}
      </dl>

      <div className="space-y-6">
        {[...bySubject.entries()].map(([subjectId, s]) => (
          <section key={subjectId} aria-labelledby={`inv-${subjectId}`} className="overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5">
            <h2 id={`inv-${subjectId}`} className="border-b bg-slate-50/70 px-4 py-3 font-semibold">
              {s.name}
            </h2>
            {/* relative: keeps the absolutely positioned sr-only header inside the scroll box */}
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[40rem] text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-2 font-medium">Topic</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Published</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Foundation</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Intermediate</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">Advanced</th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">In review</th>
                    <th scope="col" className="px-4 py-2"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {s.rows.map((r) => {
                    const low = r.isActive && r.published < LOW_COVERAGE_THRESHOLD;
                    return (
                      <tr key={r.topicId}>
                        <th scope="row" className="px-4 py-2.5 text-left font-medium">
                          <span className="flex flex-wrap items-center gap-2">
                            <Link href={`/admin/questions?topic=${r.topicId}`} className="hover:text-primary hover:underline">
                              {r.topicName}
                            </Link>
                            {!r.isActive && <Badge variant="outline">Hidden</Badge>}
                            {low && (
                              <Badge variant="warning" className="gap-1">
                                <AlertTriangle className="size-3" aria-hidden /> Low
                              </Badge>
                            )}
                          </span>
                        </th>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{r.published}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{r.publishedByDifficulty.foundation}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{r.publishedByDifficulty.intermediate}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{r.publishedByDifficulty.advanced}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-muted-foreground">{r.inReview + r.approved}</td>
                        <td className="px-4 py-2.5 text-right">
                          <Button asChild variant="ghost" size="sm">
                            <Link href={`/admin/questions/new?topic=${r.topicId}`} aria-label={`Add a question to ${r.topicName}`}>
                              <Plus aria-hidden /> Add
                            </Link>
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        ))}
      </div>
    </>
  );
}
