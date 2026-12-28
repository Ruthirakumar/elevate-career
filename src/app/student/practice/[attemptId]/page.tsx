import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { requireRole } from "@/lib/auth/session";
import { getAttempt } from "@/services/quizzes";
import { QuizPlayer } from "./quiz-player";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Practice" };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function AttemptPage({ params }: PageProps<"/student/practice/[attemptId]">) {
  const user = await requireRole("student");
  const { attemptId } = await params;
  if (!UUID.test(attemptId)) notFound();
  const attempt = await getAttempt(attemptId);
  if (!attempt || attempt.studentId !== user.id) notFound();
  if (attempt.status === "completed") redirect(`/student/practice/${attempt.id}/results`);
  return <QuizPlayer attempt={attempt} />;
}
