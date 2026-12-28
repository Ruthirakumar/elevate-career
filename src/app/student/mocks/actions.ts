"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import type { FormState } from "@/lib/validations/auth";
import { saveMockAnswerSchema } from "@/lib/validations/mock";
import { saveMockAnswer, startMock, submitMock } from "@/services/mocks";

export async function startMockAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireRole("student");
  const id = z.uuid().safeParse(formData.get("mockId"));
  if (!id.success) return { message: "Couldn't find that mock exam." };
  const r = await startMock(id.data);
  if (!r.ok) return { message: r.message };
  redirect(`/student/mocks/attempt/${r.id}`);
}

export async function saveMockAnswerAction(
  input: z.input<typeof saveMockAnswerSchema>,
): Promise<{ ok: true; timeUp: boolean } | { ok: false; message: string }> {
  await requireRole("student");
  const parsed = saveMockAnswerSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Couldn't read your answer." };
  return saveMockAnswer(parsed.data);
}

export async function submitMockAction(attemptId: string): Promise<{ ok: false; message: string } | void> {
  await requireRole("student");
  const id = z.uuid().safeParse(attemptId);
  if (!id.success) return { ok: false, message: "Couldn't find that mock exam." };
  const r = await submitMock(id.data);
  if (!r.ok) return r;
  redirect(`/student/mocks/attempt/${id.data}/results`);
}
