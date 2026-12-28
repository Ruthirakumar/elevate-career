import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { MockResults } from "@/components/quiz/mock-results";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { getMockAttempt } from "@/services/mocks";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Mock results" };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function MockResultsPage({ params }: PageProps<"/student/mocks/attempt/[attemptId]/results">) {
  const user = await requireRole("student");
  const { attemptId } = await params;
  if (!UUID.test(attemptId)) notFound();
  const a = await getMockAttempt(attemptId);
  if (!a || a.studentId !== user.id) notFound();
  if (a.status !== "submitted") redirect(`/student/mocks/attempt/${a.id}`);
  return (
    <div className="mx-auto max-w-4xl">
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4">
        <Link href="/student/mocks"><ArrowLeft aria-hidden /> Mock exams</Link>
      </Button>
      <MockResults a={a} practiseHref={(topicId) => `/student/practice/topic/${topicId}`} />
    </div>
  );
}
