"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { writeAudit } from "@/lib/audit";
import { fieldErrorsOf, type FormState } from "@/lib/validations/auth";
import { aiSettingsSchema, lessonJobSchema, questionJobSchema } from "@/lib/validations/ai";
import { advanceJob, cancelJob, createJob, regenerateQuestion, resumeJob, type AdvanceResult } from "@/services/ai/jobs";

/* Admin check here + RLS (is_admin) on every table these touch. */

function formObject(formData: FormData) {
  return Object.fromEntries([...formData.entries()].filter(([k]) => !k.startsWith("$")));
}

export async function createQuestionJob(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("admin");
  const parsed = questionJobSchema.safeParse(formObject(formData));
  if (!parsed.success) return { message: "Please fix the highlighted fields.", fieldErrors: fieldErrorsOf(parsed.error) };

  const result = await createJob(user, { kind: "questions", ...parsed.data });
  if (!result.ok) return { message: result.message, fieldErrors: result.field ? { [result.field]: [result.message] } : undefined };
  await writeAudit({ actorId: user.id, action: "ai.job_create", entityType: "generation_job", entityId: result.jobId, details: { kind: "questions", count: parsed.data.count } });
  redirect(`/admin/ai/jobs/${result.jobId}`);
}

export async function createLessonJob(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("admin");
  const parsed = lessonJobSchema.safeParse(formObject(formData));
  if (!parsed.success) return { message: "Check the options and try again." };

  const result = await createJob(user, { kind: "lessons", ...parsed.data });
  if (!result.ok) return { message: result.message };
  await writeAudit({ actorId: user.id, action: "ai.job_create", entityType: "generation_job", entityId: result.jobId, details: { kind: "lessons", count: parsed.data.count } });
  redirect(`/admin/ai/jobs/${result.jobId}`);
}

/** Runs the next batch of a job. Called repeatedly by the job page while it is open. */
export async function advanceGenerationJob(jobId: string): Promise<AdvanceResult> {
  const user = await requireRole("admin");
  const id = z.uuid().parse(jobId);
  const result = await advanceJob(user, id);
  if (result.state !== "busy") {
    revalidatePath("/admin/questions", "layout");
    revalidatePath("/admin/curriculum", "layout");
    revalidatePath("/admin/ai", "layout");
  }
  return result;
}

export async function cancelGenerationJob(formData: FormData): Promise<void> {
  const user = await requireRole("admin");
  const id = z.uuid().parse(formData.get("id"));
  if (await cancelJob(id)) await writeAudit({ actorId: user.id, action: "ai.job_cancel", entityType: "generation_job", entityId: id });
  revalidatePath("/admin/ai", "layout");
  refresh();
}

export async function resumeGenerationJob(formData: FormData): Promise<void> {
  const user = await requireRole("admin");
  const id = z.uuid().parse(formData.get("id"));
  if (await resumeJob(id)) await writeAudit({ actorId: user.id, action: "ai.job_resume", entityType: "generation_job", entityId: id });
  revalidatePath("/admin/ai", "layout");
  refresh();
}

export async function saveAiSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("admin");
  const parsed = aiSettingsSchema.safeParse(formObject(formData));
  if (!parsed.success) return { message: "Please fix the highlighted fields.", fieldErrors: fieldErrorsOf(parsed.error) };
  const s = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("ai_settings")
    .update({
      generation_enabled: s.generationEnabled,
      cross_check_enabled: s.crossCheckEnabled,
      monthly_budget_usd: s.monthlyBudgetUsd,
      max_items_per_job: s.maxItemsPerJob,
      model: s.model,
      input_usd_per_mtok: s.inputUsdPerMtok,
      output_usd_per_mtok: s.outputUsdPerMtok,
      cache_read_usd_per_mtok: s.cacheReadUsdPerMtok,
      cache_write_usd_per_mtok: s.cacheWriteUsdPerMtok,
      prices_checked_on: s.pricesCheckedOn,
      updated_by: user.id,
    })
    .eq("id", true);
  if (error) return { message: "Couldn't save the settings. Please try again." };
  await writeAudit({ actorId: user.id, action: "ai.settings_update", entityType: "ai_settings", details: s });
  revalidatePath("/admin/ai", "layout");
  refresh();
  return { ok: true, message: "AI settings saved." };
}

export type RegenerateState = FormState & { newId?: string };

export async function regenerateQuestionAction(_prev: RegenerateState, formData: FormData): Promise<RegenerateState> {
  const user = await requireRole("admin");
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) return { message: "Couldn't read that request." };
  const reason = String(formData.get("reason") ?? "").trim().slice(0, 300) || null;

  const result = await regenerateQuestion(user, id.data, reason);
  if (!result.ok) return { message: result.message };
  await writeAudit({ actorId: user.id, action: "question.regenerate", entityType: "question", entityId: id.data, details: { newId: result.newId } });
  revalidatePath("/admin/questions", "layout");
  refresh();
  return {
    ok: true,
    newId: result.newId,
    message: result.validated ? "Replacement written and passed every check." : "Replacement written; it has flags to review.",
  };
}
