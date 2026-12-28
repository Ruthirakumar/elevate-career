import type { Metadata } from "next";
import Link from "next/link";
import { NotConnected } from "@/components/dashboard/not-connected";
import { ChevronRight, Clock, FileText, Plus } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { listMocks } from "@/services/mocks";
import { MOCK_STATUS_BADGE, MOCK_STATUS_LABEL } from "@/services/mocks/types";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Mock exams" };

export default async function MocksPage() {
  await requireRole("admin");
  const mocks = await listMocks();
  return (
    <>
      <PageHeader
        title="Mock exams"
        description="Build timed exams from approved questions. The same question can be used in many mocks."
        actions={
          <Button asChild>
            <Link href="/admin/mocks/new"><Plus aria-hidden /> New mock</Link>
          </Button>
        }
      />
      {mocks === null ? (
        <NotConnected what="Mock exams" migration="0007" />
      ) : mocks.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center shadow-card ring-1 ring-slate-900/5">
          <FileText className="mx-auto size-8 text-muted-foreground" aria-hidden />
          <p className="mt-2 font-medium">No mock exams yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Create one, add approved questions, then publish it for students.</p>
        </div>
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5">
          {mocks.map((m) => (
            <li key={m.id}>
              <Link href={`/admin/mocks/${m.id}`} className="flex items-center gap-3 px-4 py-4 hover:bg-slate-50 sm:px-5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{m.title}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                    <span>{m.questionCount} question{m.questionCount === 1 ? "" : "s"}</span>
                    <span className="flex items-center gap-1"><Clock className="size-3" aria-hidden /> {m.timeLimitMinutes} min</span>
                    {m.yearGroup && <span>Year {m.yearGroup}+</span>}
                    <span>{m.sittings} sitting{m.sittings === 1 ? "" : "s"}</span>
                  </span>
                </span>
                <Badge variant={MOCK_STATUS_BADGE[m.status]} className="shrink-0">{MOCK_STATUS_LABEL[m.status]}</Badge>
                <ChevronRight className="hidden size-4 shrink-0 text-muted-foreground sm:block" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
