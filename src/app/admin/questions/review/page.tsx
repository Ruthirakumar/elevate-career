import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Sparkles } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { getJob } from "@/services/ai/jobs";
import { listReviewQueue } from "@/services/questions";
import { ReviewQueue } from "./review-queue";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Review queue" };
// Regenerate calls Claude from a server action on this page.
export const maxDuration = 300;

const UUID = /^[0-9a-f-]{36}$/i;

export default async function ReviewPage({ searchParams }: PageProps<"/admin/questions/review">) {
  await requireRole("admin");
  const sp = await searchParams;
  const jobParam = typeof sp.job === "string" && UUID.test(sp.job) ? sp.job : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const [{ items, total, pageSize }, job] = await Promise.all([
    listReviewQueue({ jobId: jobParam, page }),
    jobParam ? getJob(jobParam) : Promise.resolve(null),
  ]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => `/admin/questions/review?${new URLSearchParams({ ...(jobParam ? { job: jobParam } : {}), page: String(p) })}`;

  return (
    <>
      <PageHeader
        title="Review queue"
        description={
          job
            ? `${total} question${total === 1 ? "" : "s"} from the ${job.topicName} job waiting for review.`
            : `${total} question${total === 1 ? "" : "s"} waiting. Nothing reaches students until you approve and publish it.`
        }
        actions={
          <>
            {job && (
              <Button asChild variant="outline">
                <Link href="/admin/questions/review">Show all</Link>
              </Button>
            )}
            <Button asChild variant="outline">
              <Link href="/admin/questions">All questions</Link>
            </Button>
          </>
        }
      />
      {items.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 text-center shadow-card ring-1 ring-slate-900/5">
          <p className="font-medium">Nothing to review.</p>
          <p className="mt-1 text-sm text-muted-foreground">Generated questions appear here after their automatic checks.</p>
          <Button asChild className="mt-4">
            <Link href="/admin/questions/generate">
              <Sparkles aria-hidden /> Generate questions
            </Link>
          </Button>
        </div>
      ) : (
        <ReviewQueue items={items} />
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-6 flex items-center justify-between gap-2">
          {page > 1 ? (
            <Button asChild variant="outline"><Link href={href(page - 1)}><ChevronLeft aria-hidden /> Previous</Link></Button>
          ) : <span />}
          <span className="text-sm text-muted-foreground">Page {page} of {pages}</span>
          {page < pages ? (
            <Button asChild variant="outline"><Link href={href(page + 1)}>Next <ChevronRight aria-hidden /></Link></Button>
          ) : <span />}
        </nav>
      )}
    </>
  );
}
