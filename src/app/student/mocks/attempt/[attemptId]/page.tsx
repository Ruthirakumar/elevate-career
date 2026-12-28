import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { getMockAttempt } from "@/services/mocks";
import { ExamPlayer } from "./exam-player";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Mock exam" };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function MockAttemptPage({ params }: PageProps<"/student/mocks/attempt/[attemptId]">) {
  const user = await requireRole("student");
  const { attemptId } = await params;
  if (!UUID.test(attemptId)) notFound();
  const attempt = await getMockAttempt(attemptId);
  if (!attempt || attempt.studentId !== user.id) notFound();
  if (attempt.status === "submitted") redirect(`/student/mocks/attempt/${attempt.id}/results`);
  return <ExamPlayer attempt={attempt} />;
}
