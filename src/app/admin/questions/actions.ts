"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { writeAudit } from "@/lib/audit";
import { fieldErrorsOf, type FormState } from "@/lib/validations/auth";
import { questionDraftSchema, statusChangeSchema } from "@/lib/validations/question";
import { checkQuestion } from "@/services/questions/checks";
import { OPTION_TYPES, PROBLEM_LABEL, STATUS_LABEL, TRANSITIONS, type QuestionStatus } from "@/services/questions/types";

/* Admin check here + RLS (is_admin) inside save_question / set_question_status. */
async function adminContext() {
  const user = await requireRole("admin");
  return { user, supabase: await createClient() };
}

function refreshQuestions() {
  revalidatePath("/admin/questions", "layout");
  refresh();
}

type DbError = { code?: string; message: string };

/** Turns database errors into messages an admin can act on. */
function dbMessage(error: DbError): string {
  const m = error.message;
  if (error.code === "23505" && m.includes("questions_unique_content")) {
    return "An identical question already exists in this topic.";
  }
  if (error.code === "23505" && m.includes("answer_options_unique_body")) return "Two options are the same.";
  if (error.code === "23514") {
    const ready = m.match(/not ready to be (\w+): (.+)$/);
    if (ready) {
      const fixes = ready[2].split(", ").map((c) => PROBLEM_LABEL[c] ?? c);
      return `A question that is ${STATUS_LABEL[ready[1] as QuestionStatus]?.toLowerCase() ?? ready[1]} must be complete. Please ${fixes.join("; ")}.`;
    }
    if (m.includes("does not belong")) return "That subtopic belongs to a different topic.";
    if (m.includes("cannot move")) return "That status change isn't allowed from the question's current status.";
  }
  if (error.code === "22023") return m; // our own readable messages (e.g. rejection reason)
  if (error.code === "42501") return "You don't have permission to do that.";
  if (error.code === "P0002") return "That question no longer exists.";
  return "Something went wrong. Please try again.";
}

const DONE: Record<QuestionStatus, string> = {
  draft: "Question moved to draft.",
  ai_validated: "Question marked as AI validated.",
  pending_review: "Submitted for review.",
  approved: "Question approved.",
  published: "Question published.",
  rejected: "Question rejected.",
  archived: "Question archived.",
};

/**
 * The steps from one status to another, going through review when needed:
 * an AI-validated question is approved via pending_review, and "publish"
 * from review goes via approved. Null when the move isn't possible.
 */
function pathTo(from: QuestionStatus, to: QuestionStatus): QuestionStatus[] | null {
  if (from === to) return [];
  if (TRANSITIONS[from].includes(to)) return [to];
  const via = from === "ai_validated" ? (["pending_review", "approved"] as QuestionStatus[]) : from === "pending_review" ? (["approved"] as QuestionStatus[]) : null;
  if (!via) return null;
  const path: QuestionStatus[] = [];
  for (const step of via) {
    path.push(step);
    if (step === to) return path;
  }
  return to === "published" ? [...path, "published"] : null;
}

const PAYLOAD_ERROR: FormState = { message: "The form couldn't be read. Reload the page and try again." };

export async function saveQuestion(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, supabase } = await adminContext();
  let raw: unknown;
  try {
    raw = JSON.parse(String(formData.get("payload") ?? ""));
  } catch {
    return PAYLOAD_ERROR;
  }
  const parsed = questionDraftSchema.safeParse(raw);
  if (!parsed.success) {
    return { message: "Please fix the highlighted fields.", fieldErrors: fieldErrorsOf(parsed.error) };
  }
  const q = parsed.data;
  const intent = formData.get("intent") === "submit" ? "submit" : "save";
  const usesOptions = OPTION_TYPES.has(q.type);

  const { data: id, error } = await supabase.rpc("save_question", {
    p: {
      id: q.id ?? null,
      topic_id: q.topicId,
      subtopic_id: q.subtopicId,
      type: q.type,
      difficulty: q.difficulty,
      stem: q.stem,
      diagram_svg: q.type === "visual" ? q.diagramSvg : null,
      accepted_answers: usesOptions ? [] : q.acceptedAnswers.filter(Boolean),
      explanation: q.explanation,
      marks: q.marks,
      estimated_seconds: q.estimatedSeconds,
      learning_objective: q.learningObjective,
      year_group: q.yearGroup,
      options: usesOptions ? q.options.map((o) => ({ body: o.body, is_correct: o.isCorrect })) : [],
      tags: [...new Set(q.tags)],
    },
  });
  if (error || typeof id !== "string") return { message: dbMessage(error ?? { message: "no id" }) };

  await writeAudit({ actorId: user.id, action: q.id ? "question.update" : "question.create", entityType: "question", entityId: id });

  let message = q.id ? "Saved." : "Question created.";
  let ok = true;
  if (intent === "submit") {
    const { blocking } = checkQuestion({ ...q, id });
    if (blocking.length) {
      ok = false;
      message = `Saved, but not submitted yet: ${blocking.map((b) => b.message).join(" ")}`;
    } else {
      const { error: statusError } = await supabase.rpc("set_question_status", { p_id: id, p_to: "pending_review", p_note: null });
      if (statusError) {
        ok = false;
        message = `Saved, but not submitted: ${dbMessage(statusError)}`;
      } else {
        message = "Saved and submitted for review.";
        await writeAudit({ actorId: user.id, action: "question.status", entityType: "question", entityId: id, details: { to: "pending_review" } });
      }
    }
  }

  refreshQuestions();
  if (!q.id) redirect(`/admin/questions/${id}?created=1`);
  return { ok, message };
}

/** One step through the lifecycle, or two for "Approve and publish". */
export async function changeQuestionStatus(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, supabase } = await adminContext();
  const id = z.uuid().safeParse(formData.get("id"));
  const rawTo = formData.get("to");
  const andPublish = rawTo === "approve_publish";
  const parsed = statusChangeSchema.safeParse({ to: andPublish ? "approved" : rawTo, note: formData.get("note") || undefined });
  if (!id.success || !parsed.success) {
    return { message: "Couldn't read that request.", fieldErrors: parsed.success ? undefined : fieldErrorsOf(parsed.error) };
  }
  const target: QuestionStatus = andPublish ? "published" : parsed.data.to;
  const { data: current } = await supabase.from("questions").select("status, source").eq("id", id.data).maybeSingle();
  if (!current) return { message: "That question no longer exists." };
  const from = current.status as QuestionStatus;
  // A flagged AI draft is decided from the review queue: it passes through "pending review" first.
  const viaReview = from === "draft" && current.source === "ai" && (target === "approved" || target === "published" || target === "rejected");
  const rest = viaReview ? pathTo("pending_review", target) : null;
  const steps = viaReview ? (rest ? ["pending_review" as QuestionStatus, ...rest] : null) : pathTo(from, target);
  if (!steps) return { message: "That status change isn't allowed from the question's current status." };
  if (!steps.length) return { ok: true, message: DONE[target] };

  for (const to of steps) {
    const { error } = await supabase.rpc("set_question_status", { p_id: id.data, p_to: to, p_note: parsed.data.note ?? null });
    if (error) {
      refreshQuestions();
      return { message: dbMessage(error) };
    }
    await writeAudit({ actorId: user.id, action: "question.status", entityType: "question", entityId: id.data, details: { to } });
  }
  refreshQuestions();
  return { ok: true, message: DONE[target] };
}

const BULK_TARGETS = ["pending_review", "approved", "published", "archived"] as const;
const BULK_DONE: Record<(typeof BULK_TARGETS)[number], string> = {
  pending_review: "submitted for review",
  approved: "approved",
  published: "published",
  archived: "archived",
};
const bulkSchema = z.object({
  ids: z.array(z.uuid()).min(1, "Select at least one question.").max(100, "Select up to 100 questions at a time."),
  to: z.enum(BULK_TARGETS),
});

/** Bulk submit / approve / publish / archive. Each question is changed on its own; failures are reported. */
export async function bulkChangeStatus(input: { ids: string[]; to: (typeof BULK_TARGETS)[number] }): Promise<FormState> {
  const { user, supabase } = await adminContext();
  const parsed = bulkSchema.safeParse(input);
  if (!parsed.success) return { message: parsed.error.issues[0]?.message ?? "Invalid selection." };
  const { ids, to } = parsed.data;

  const { data: current, error } = await supabase.from("questions").select("id, status").in("id", ids);
  if (error) return { message: "Couldn't load the selected questions." };

  let changed = 0;
  const skipped: string[] = [];
  for (const row of current as { id: string; status: QuestionStatus }[]) {
    if (row.status === to) continue;
    const steps = pathTo(row.status, to);
    if (!steps) {
      skipped.push(`${STATUS_LABEL[row.status].toLowerCase()} questions can't be ${BULK_DONE[to]}`);
      continue;
    }
    let failed: string | null = null;
    for (const step of steps) {
      const { error: e } = await supabase.rpc("set_question_status", { p_id: row.id, p_to: step, p_note: null });
      if (e) {
        failed = dbMessage(e);
        break;
      }
    }
    if (failed) skipped.push(failed);
    else changed++;
  }

  await writeAudit({ actorId: user.id, action: "question.bulk_status", entityType: "question", details: { to, requested: ids.length, changed } });
  refreshQuestions();

  const label = BULK_DONE[to];
  if (!skipped.length) return { ok: true, message: `${changed} question${changed === 1 ? "" : "s"} ${label}.` };
  const reasons = [...new Set(skipped)].slice(0, 2).join(" ");
  return {
    ok: changed > 0,
    message: `${changed} of ${ids.length} ${label}. ${skipped.length} couldn't change: ${reasons}`,
  };
}

/** Only drafts can be deleted (RLS enforces it too); everything else is archived. */
export async function deleteQuestion(formData: FormData): Promise<void> {
  const { user, supabase } = await adminContext();
  const id = z.uuid().parse(formData.get("id"));
  const { data, error } = await supabase.from("questions").delete().eq("id", id).eq("status", "draft").select("id");
  if (error || !data?.length) redirect(`/admin/questions/${id}?error=delete`);
  await writeAudit({ actorId: user.id, action: "question.delete", entityType: "question", entityId: id });
  revalidatePath("/admin/questions", "layout");
  redirect("/admin/questions?deleted=1");
}
