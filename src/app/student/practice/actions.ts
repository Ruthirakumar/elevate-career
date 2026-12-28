"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import type { FormState } from "@/lib/validations/auth";
import { startPracticeSchema, submitAnswerSchema } from "@/lib/validations/practice";
import { finishAttempt, startPractice, startRetry, submitAnswer } from "@/services/quizzes";
import type { Feedback } from "@/services/quizzes/types";

export async function startPracticeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("student");
  const parsed = startPracticeSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { message: "Please choose your practice options again." };
  const r = await startPractice(parsed.data);
  if (!r.ok) return { message: r.message };
  redirect(`/student/practice/${r.id}`);
}

export async function submitAnswerAction(
  input: z.input<typeof submitAnswerSchema>,
): Promise<{ ok: true; feedback: Feedback } | { ok: false; message: string }> {
  await requireRole("student");
  const parsed = submitAnswerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Couldn't read your answer." };
  return submitAnswer(parsed.data);
}

export async function finishAttemptAction(attemptId: string): Promise<{ ok: false; message: string } | void> {
  await requireRole("student");
  const id = z.uuid().safeParse(attemptId);
  if (!id.success) return { ok: false, message: "Couldn't find that session." };
  const r = await finishAttempt(id.data);
  if (!r.ok) return r;
  redirect(`/student/practice/${id.data}/results`);
}

export async function retryIncorrectAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("student");
  const id = z.uuid().safeParse(formData.get("attemptId"));
  if (!id.success) return { message: "Couldn't find that session." };
  const r = await startRetry(id.data);
  if (!r.ok) return { message: r.message };
  redirect(`/student/practice/${r.id}`);
}
