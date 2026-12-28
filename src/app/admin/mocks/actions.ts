"use server";

import { revalidatePath, refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { writeAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fieldErrorsOf, type FormState } from "@/lib/validations/auth";
import { mockDetailsSchema } from "@/lib/validations/mock";

type DbError = { code?: string; message: string };

async function adminContext() {
  const user = await requireRole("admin");
  return { user, supabase: await createClient() };
}

function done(id?: string) {
  revalidatePath("/admin/mocks", "layout");
  if (id) revalidatePath(`/admin/mocks/${id}`);
  refresh();
}

/** Messages from the mock triggers are written for admins; anything else is logged. */
function dbMessage(e: DbError): string {
  if (["23514", "55000", "P0002"].includes(e.code ?? "")) return e.message;
  if (e.code === "23503") return "This mock has been sat by students, so it can't be deleted. Archive it instead.";
  console.error("[mocks]", e.code, e.message);
  return "Something went wrong. Please try again.";
}

const idSchema = z.uuid();

export async function createMock(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, supabase } = await adminContext();
  const parsed = mockDetailsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { message: "Please fix the highlighted fields.", fieldErrors: fieldErrorsOf(parsed.error) };
  const d = parsed.data;
  const { data, error } = await supabase
    .from("mock_exams")
    .insert({ title: d.title, instructions: d.instructions, time_limit_minutes: d.timeLimitMinutes, year_group: d.yearGroup, created_by: user.id })
    .select("id")
    .single();
  if (error) return { message: dbMessage(error) };
  await writeAudit({ actorId: user.id, action: "mock.create", entityType: "mock_exam", entityId: data.id, details: { title: d.title } });
  revalidatePath("/admin/mocks");
  redirect(`/admin/mocks/${data.id}`);
}

export async function updateMock(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, supabase } = await adminContext();
  const id = idSchema.safeParse(formData.get("id"));
  const parsed = mockDetailsSchema.safeParse(Object.fromEntries(formData));
  if (!id.success) return { message: "Couldn't read that request." };
  if (!parsed.success) return { message: "Please fix the highlighted fields.", fieldErrors: fieldErrorsOf(parsed.error) };
  const d = parsed.data;
  const { error } = await supabase
    .from("mock_exams")
    .update({ title: d.title, instructions: d.instructions, time_limit_minutes: d.timeLimitMinutes, year_group: d.yearGroup })
    .eq("id", id.data);
  if (error) return { message: dbMessage(error) };
  await writeAudit({ actorId: user.id, action: "mock.update", entityType: "mock_exam", entityId: id.data });
  done(id.data);
  return { ok: true, message: "Mock details saved." };
}

const STATUS_DONE = { draft: "Moved back to draft.", published: "Published. Students can sit it now.", archived: "Archived." } as const;

export async function setMockStatus(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, supabase } = await adminContext();
  const id = idSchema.safeParse(formData.get("id"));
  const to = z.enum(["draft", "published", "archived"]).safeParse(formData.get("to"));
  if (!id.success || !to.success) return { message: "Couldn't read that request." };
  const { error } = await supabase.from("mock_exams").update({ status: to.data }).eq("id", id.data);
  if (error) return { message: dbMessage(error) };
  await writeAudit({ actorId: user.id, action: "mock.status", entityType: "mock_exam", entityId: id.data, details: { to: to.data } });
  done(id.data);
  return { ok: true, message: STATUS_DONE[to.data] };
}

export async function deleteMock(formData: FormData): Promise<void> {
  const { user, supabase } = await adminContext();
  const id = idSchema.safeParse(formData.get("id"));
  if (!id.success) return;
  const { error } = await supabase.from("mock_exams").delete().eq("id", id.data);
  if (error) redirect(`/admin/mocks/${id.data}?error=delete`);
  await writeAudit({ actorId: user.id, action: "mock.delete", entityType: "mock_exam", entityId: id.data });
  revalidatePath("/admin/mocks");
  redirect("/admin/mocks");
}

export async function addMockQuestions(input: { mockId: string; questionIds: string[] }): Promise<FormState> {
  const { user, supabase } = await adminContext();
  const parsed = z.object({ mockId: z.uuid(), questionIds: z.array(z.uuid()).min(1).max(100) }).safeParse(input);
  if (!parsed.success) return { message: "Choose at least one question." };
  const { data, error } = await supabase.rpc("add_mock_questions", { p_mock: parsed.data.mockId, p_questions: parsed.data.questionIds });
  if (error) return { message: dbMessage(error) };
  await writeAudit({ actorId: user.id, action: "mock.add_questions", entityType: "mock_exam", entityId: parsed.data.mockId, details: { added: data } });
  done(parsed.data.mockId);
  return { ok: true, message: `${data} question${data === 1 ? "" : "s"} added.` };
}

export async function changeMockQuestion(input: { mockId: string; questionId: string; op: "up" | "down" | "remove" }): Promise<FormState> {
  const { user, supabase } = await adminContext();
  const parsed = z.object({ mockId: z.uuid(), questionId: z.uuid(), op: z.enum(["up", "down", "remove"]) }).safeParse(input);
  if (!parsed.success) return { message: "Couldn't read that request." };
  const { mockId, questionId, op } = parsed.data;
  const { error } =
    op === "remove"
      ? await supabase.rpc("remove_mock_question", { p_mock: mockId, p_question: questionId })
      : await supabase.rpc("move_mock_question", { p_mock: mockId, p_question: questionId, p_offset: op === "up" ? -1 : 1 });
  if (error) return { message: dbMessage(error) };
  if (op === "remove") await writeAudit({ actorId: user.id, action: "mock.remove_question", entityType: "mock_exam", entityId: mockId, details: { questionId } });
  done(mockId);
  return { ok: true };
}
