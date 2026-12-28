import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { MockResults } from "@/components/quiz/mock-results";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { getMyChild } from "@/services/family";
import { getMockAttempt } from "@/services/mocks";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Mock result" };

export default async function ChildMockResultPage({ params }: PageProps<"/parent/child/[childId]/mocks/[attemptId]">) {
  const parent = await requireRole("parent");
  const { childId, attemptId } = await params;
  const child = await getMyChild(parent.id, childId);
  if (!child || !/^[0-9a-f-]{36}$/i.test(attemptId)) notFound();
  const a = await getMockAttempt(attemptId);
  // Only finished papers, and only this child's (the database also checks the parent link).
  if (!a || a.studentId !== child.id || a.status !== "submitted") notFound();
  return (
    <div className="mx-auto max-w-4xl">
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4">
        <Link href={`/parent/child/${child.id}`}><ArrowLeft aria-hidden /> {child.displayName}&apos;s progress</Link>
      </Button>
      <MockResults a={a} />
    </div>
  );
}
