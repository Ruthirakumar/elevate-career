"use server";

import { refresh } from "next/cache";
import { writeAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { fieldErrorsOf, type FormState } from "@/lib/validations/auth";
import { learningSettingsSchema } from "@/lib/validations/planner";

export async function saveLearningSettings(_prev: FormState, formData: FormData): Promise<FormState> {
  const admin = await requireRole("admin");
  const parsed = learningSettingsSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { message: "Please fix the highlighted fields.", fieldErrors: fieldErrorsOf(parsed.error) };
  const d = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("learning_settings")
    .update({
      weak_threshold: d.weakThreshold,
      weak_min_answers: d.weakMinAnswers,
      mastery_threshold: d.masteryThreshold,
      mastery_min_answers: d.masteryMinAnswers,
      daily_target: d.dailyTarget,
      updated_by: admin.id,
    })
    .eq("id", true)
    .select("id");
  if (error || !data?.length) {
    if (error) console.error("[settings]", error.code, error.message);
    return { message: "Couldn't save the settings. Please try again." };
  }
  await writeAudit({ actorId: admin.id, action: "settings.learning.update", entityType: "learning_settings", entityId: "1", details: d });
  refresh();
  return { ok: true, message: "Learning rules saved." };
}
