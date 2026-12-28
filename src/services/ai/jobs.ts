import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { CurrentUser } from "@/lib/auth/session";
import { questionDraftSchema } from "@/lib/validations/question";
import type { LessonJobInput, QuestionJobInput } from "@/lib/validations/ai";
import { answerAgrees, checkQuestion } from "@/services/questions/checks";
import type { Difficulty, QuestionDraft, QuestionStatus, QuestionType, QuestionValidation } from "@/services/questions/types";
import type { JobView } from "./job-types";
import { generateLessons } from "./lessons";
import { crossCheckQuestions, generateQuestions, QUESTIONS_PER_BATCH, toDraft, type CrossCheck, type GeneratedQuestion } from "./questions";
import { checkBudget, estimateCost, getAiSettings, logUsage, type AiSettings } from "./usage";

/**
 * Generation jobs (spec §5A–D, §6). A job asks for N questions or lessons and
 * is worked in small batches, each well inside a hosting time limit. The admin's
 * job page calls advanceJob() repeatedly; a database lease makes sure only one
 * batch of a job runs at a time, even with two tabs open.
 *
 * Every Claude call is priced and logged (failures too), checked against the
 * monthly budget first, and nothing generated is ever published automatically.
 */

type Db = Awaited<ReturnType<typeof createClient>>;

type JobRow = {
  id: string; kind: "questions" | "lessons"; status: JobView["status"]; subject_id: string; topic_id: string;
  subtopic_id: string | null; params: Record<string, unknown>; requested_count: number; attempted_count: number;
  produced_count: number; validated_count: number; flagged_count: number; skipped_count: number; batches_done: number;
  failed_batches: number; estimated_cost_usd: number | string; cost_usd: number | string; input_tokens: number;
  output_tokens: number; last_error: string | null; lease_until: string | null; created_at: string; finished_at: string | null;
  subjects?: { name: string } | null; topics?: { name: string; description: string | null } | null;
  subtopics?: { name: string } | null; profiles?: { display_name: string } | null;
};

const JOB_SELECT =
  "*, subjects(name), topics(name, description), subtopics(name), profiles!generation_jobs_requested_by_fkey(display_name)";

export function toJobView(r: JobRow): JobView {
  return {
    id: r.id,
    kind: r.kind,
    status: r.status,
    subjectName: r.subjects?.name ?? "",
    topicId: r.topic_id,
    topicName: r.topics?.name ?? "",
    subtopicName: r.subtopics?.name ?? null,
    params: r.params,
    requestedCount: r.requested_count,
    attemptedCount: r.attempted_count,
    producedCount: r.produced_count,
    validatedCount: r.validated_count,
    flaggedCount: r.flagged_count,
    skippedCount: r.skipped_count,
    batchesDone: r.batches_done,
    failedBatches: r.failed_batches,
    estimatedCostUsd: Number(r.estimated_cost_usd),
    costUsd: Number(r.cost_usd),
    inputTokens: r.input_tokens,
    outputTokens: r.output_tokens,
    lastError: r.last_error,
    leaseUntil: r.lease_until,
    requestedByName: r.profiles?.display_name ?? null,
    createdAt: r.created_at,
    finishedAt: r.finished_at,
  };
}

export async function getJob(id: string): Promise<JobView | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("generation_jobs").select(JOB_SELECT).eq("id", id).maybeSingle();
  if (error) {
    if (error.code === "22P02") return null;
    throw new Error(`Couldn't load the job: ${error.message}`);
  }
  return data ? toJobView(data as JobRow) : null;
}

export async function listJobs(limit = 20): Promise<JobView[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("generation_jobs").select(JOB_SELECT).order("created_at", { ascending: false }).limit(limit);
  if (error) throw new Error(`Couldn't load jobs: ${error.message}`);
  return (data as JobRow[]).map(toJobView);
}

/* ------------------------------ creating ------------------------------ */

async function topicContext(supabase: Db, topicId: string, subtopicId?: string) {
  const { data: topic } = await supabase.from("topics").select("id, subject_id, name, description, subjects(name)").eq("id", topicId).maybeSingle();
  if (!topic) return null;
  let subtopic: { id: string; name: string } | null = null;
  if (subtopicId) {
    const { data } = await supabase.from("subtopics").select("id, name").eq("id", subtopicId).eq("topic_id", topicId).maybeSingle();
    if (!data) return null;
    subtopic = data;
  }
  return { topic, subtopic };
}

export type CreateResult = { ok: true; jobId: string } | { ok: false; message: string; field?: string };

export async function createJob(
  user: CurrentUser,
  input: ({ kind: "questions" } & QuestionJobInput) | ({ kind: "lessons" } & LessonJobInput),
): Promise<CreateResult> {
  const supabase = await createClient();
  const settings = await getAiSettings();
  if (!settings.generationEnabled) return { ok: false, message: "AI generation is switched off in AI settings." };
  if (input.count > settings.maxItemsPerJob) {
    return { ok: false, field: "count", message: `Ask for at most ${settings.maxItemsPerJob} at a time (set in AI settings).` };
  }
  const ctx = await topicContext(supabase, input.topicId, input.subtopicId);
  if (!ctx) return { ok: false, field: "topicId", message: "That topic or subtopic no longer exists." };

  const estimate = estimateCost(input.kind, input.count, settings);
  const budget = await checkBudget(settings, Math.min(estimate, estimateCost(input.kind, Math.min(input.count, QUESTIONS_PER_BATCH), settings)));
  if (!budget.ok) return { ok: false, message: budget.message };

  const params =
    input.kind === "questions"
      ? { type: input.type, difficulty: input.difficulty, marks: input.marks, yearGroup: input.yearGroup, explanation: input.explanation, notes: input.notes }
      : { level: input.level, notes: input.notes };
  const { data, error } = await supabase
    .from("generation_jobs")
    .insert({
      kind: input.kind,
      requested_by: user.id,
      subject_id: ctx.topic.subject_id,
      topic_id: ctx.topic.id,
      subtopic_id: ctx.subtopic?.id ?? null,
      params,
      requested_count: input.count,
      estimated_cost_usd: Number(estimate.toFixed(4)),
    })
    .select("id")
    .single();
  if (error || !data) return { ok: false, message: "Couldn't create the job. Please try again." };
  return { ok: true, jobId: data.id };
}

export async function cancelJob(id: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("generation_jobs")
    .update({ status: "cancelled", finished_at: new Date().toISOString(), lease_until: null })
    .eq("id", id)
    .in("status", ["queued", "running"])
    .select("id");
  return Boolean(data?.length);
}

/* ------------------------------ advancing ----------------------------- */

export type AdvanceResult = { state: "worked" | "busy" | "finished"; job: JobView | null; message?: string };

type BatchOutcome = {
  attempted: number;
  produced: number;
  validated: number;
  flagged: number;
  skipped: number;
  cost: number;
  inputTokens: number;
  outputTokens: number;
  failed: boolean;
  error: string | null;
  stop?: string; // budget or settings stop the whole job
};

const MAX_FAILED_BATCHES = 3;

export async function advanceJob(user: CurrentUser, jobId: string): Promise<AdvanceResult> {
  const supabase = await createClient();
  const { data: claimed, error } = await supabase.rpc("claim_generation_job", { p_job: jobId });
  if (error) return { state: "busy", job: await getJob(jobId), message: "Couldn't start the next batch." };
  const bare = (claimed as JobRow[] | null)?.[0];
  if (!bare) {
    const job = await getJob(jobId);
    return { state: job && (job.status === "queued" || job.status === "running") ? "busy" : "finished", job };
  }
  // The claim returns the bare row; reload it with the subject/topic names the prompts need.
  const { data: full } = await supabase.from("generation_jobs").select(JOB_SELECT).eq("id", jobId).single();
  const row = { ...bare, ...(full as JobRow | null) } as JobRow;
  if (!row.topics?.name) {
    await supabase.from("generation_jobs").update({ lease_until: null }).eq("id", jobId);
    return { state: "busy", job: await getJob(jobId), message: "Couldn't load the job's topic. Retrying…" };
  }

  let outcome: BatchOutcome;
  try {
    const settings = await getAiSettings();
    outcome =
      row.kind === "questions" ? await runQuestionBatch(supabase, user, row, settings) : await runLessonBatch(supabase, user, row, settings);
  } catch (e) {
    console.error("[jobs] batch crashed", e instanceof Error ? e.message : e);
    outcome = { attempted: 0, produced: 0, validated: 0, flagged: 0, skipped: 0, cost: 0, inputTokens: 0, outputTokens: 0, failed: true, error: "The batch failed unexpectedly. It will be retried." };
  }

  const produced = row.produced_count + outcome.produced;
  const attempted = row.attempted_count + outcome.attempted;
  const failedBatches = row.failed_batches + (outcome.failed ? 1 : 0);
  const attemptLimit = Math.ceil(row.requested_count * 1.5) + 2;
  const status: JobView["status"] = outcome.stop
    ? "failed"
    : produced >= row.requested_count || attempted >= attemptLimit
      ? "completed"
      : failedBatches >= MAX_FAILED_BATCHES
        ? "failed"
        : "running";
  const lastError =
    outcome.stop ??
    (failedBatches >= MAX_FAILED_BATCHES && status === "failed" ? `Stopped after ${failedBatches} failed batches. ${outcome.error ?? ""}`.trim() : outcome.error);

  await supabase
    .from("generation_jobs")
    .update({
      status,
      attempted_count: attempted,
      produced_count: produced,
      validated_count: row.validated_count + outcome.validated,
      flagged_count: row.flagged_count + outcome.flagged,
      skipped_count: row.skipped_count + outcome.skipped,
      batches_done: row.batches_done + 1,
      failed_batches: failedBatches,
      cost_usd: Number((Number(row.cost_usd) + outcome.cost).toFixed(4)),
      input_tokens: row.input_tokens + outcome.inputTokens,
      output_tokens: row.output_tokens + outcome.outputTokens,
      last_error: lastError ? lastError.slice(0, 500) : null,
      lease_until: null,
      finished_at: status === "running" ? null : new Date().toISOString(),
    })
    .eq("id", row.id)
    .eq("status", "running"); // a cancel during the batch wins

  return { state: status === "running" ? "worked" : "finished", job: await getJob(jobId), message: lastError ?? undefined };
}

function emptyOutcome(): BatchOutcome {
  return { attempted: 0, produced: 0, validated: 0, flagged: 0, skipped: 0, cost: 0, inputTokens: 0, outputTokens: 0, failed: false, error: null };
}

/* ------------------------- question batches -------------------------- */

type QuestionParams = { type: QuestionType; difficulty: Difficulty; marks: number; yearGroup: number | null; explanation: "brief" | "detailed"; notes: string | null };

async function recentStems(supabase: Db, topicId: string): Promise<string[]> {
  const { data } = await supabase
    .from("questions")
    .select("stem")
    .eq("topic_id", topicId)
    .not("status", "in", "(rejected,archived)")
    .order("created_at", { ascending: false })
    .limit(40);
  return (data ?? []).map((r: { stem: string }) => r.stem);
}

async function runQuestionBatch(supabase: Db, user: CurrentUser, row: JobRow, settings: AiSettings): Promise<BatchOutcome> {
  const out = emptyOutcome();
  const p = row.params as QuestionParams;
  const count = Math.min(QUESTIONS_PER_BATCH, row.requested_count - row.produced_count);
  const budget = await checkBudget(settings, estimateCost("questions", count, settings));
  if (!budget.ok) return { ...out, stop: budget.message };

  const ctx = { topicId: row.topic_id, subtopicId: row.subtopic_id, type: p.type, difficulty: p.difficulty, marks: p.marks, yearGroup: p.yearGroup };
  const result = await generateQuestions({
    model: settings.model,
    subject: row.subjects?.name ?? "",
    topic: row.topics?.name ?? "",
    topicDescription: row.topics?.description ?? null,
    subtopic: row.subtopics?.name ?? null,
    type: p.type,
    difficulty: p.difficulty,
    count,
    marks: p.marks,
    yearGroup: p.yearGroup,
    explanation: p.explanation,
    notes: p.notes,
    avoid: await recentStems(supabase, row.topic_id),
  });
  out.attempted = count;
  out.cost += await logUsage({
    settings, purpose: "question_generation", usage: result.usage, ok: result.ok, error: result.ok ? null : result.message,
    jobId: row.id, actorId: user.id, itemsRequested: count, itemsReturned: result.ok ? result.data.length : 0,
  });
  out.inputTokens += result.usage?.inputTokens ?? 0;
  out.outputTokens += result.usage?.outputTokens ?? 0;
  if (!result.ok) return { ...out, failed: true, error: result.message };

  const saved = await validateAndSave(supabase, user, settings, result.data, ctx, { jobId: row.id, purpose: "question_cross_check" });
  return {
    ...out,
    produced: saved.produced,
    validated: saved.validated,
    flagged: saved.flagged,
    skipped: saved.skipped + Math.max(0, count - result.data.length),
    cost: out.cost + saved.cost,
    inputTokens: out.inputTokens + saved.inputTokens,
    outputTokens: out.outputTokens + saved.outputTokens,
  };
}

type SaveContext = { topicId: string; subtopicId: string | null; type: QuestionType; difficulty: Difficulty; marks: number; yearGroup: number | null };

/**
 * The validation pipeline (spec §5B): schema → completeness and answer checks →
 * independent answer check → duplicate search → save as ai_validated, or as a
 * draft listing every problem. Exact duplicates and unusable items are skipped.
 */
export async function validateAndSave(
  supabase: Db,
  user: CurrentUser,
  settings: AiSettings,
  generated: GeneratedQuestion[],
  ctx: SaveContext,
  opts: { jobId: string | null; purpose: "question_cross_check" },
): Promise<{ produced: number; validated: number; flagged: number; skipped: number; cost: number; inputTokens: number; outputTokens: number; ids: string[] }> {
  const res = { produced: 0, validated: 0, flagged: 0, skipped: 0, cost: 0, inputTokens: 0, outputTokens: 0, ids: [] as string[] };

  // 1. Shape: anything the editor itself would refuse is skipped.
  const drafts: QuestionDraft[] = [];
  for (const g of generated) {
    const parsed = questionDraftSchema.safeParse(toDraft(g, ctx));
    if (parsed.success) drafts.push(parsed.data as QuestionDraft);
    else res.skipped++;
  }
  if (!drafts.length) return res;

  // 2. Independent answer check, one call for the batch.
  let checks: CrossCheck[] | null = null;
  let crossCheckError: string | null = null;
  if (settings.crossCheckEnabled) {
    const check = await crossCheckQuestions(settings.model, drafts);
    res.cost += await logUsage({
      settings, purpose: opts.purpose, usage: check.usage, ok: check.ok, error: check.ok ? null : check.message,
      jobId: opts.jobId, actorId: user.id, itemsRequested: drafts.length, itemsReturned: check.ok ? check.data.length : 0,
    });
    res.inputTokens += check.usage?.inputTokens ?? 0;
    res.outputTokens += check.usage?.outputTokens ?? 0;
    if (check.ok) checks = check.data;
    else crossCheckError = check.message;
  }

  for (const [i, draft] of drafts.entries()) {
    const { blocking, warnings } = checkQuestion(draft);
    const flags: QuestionValidation["flags"] = blocking.map((b) => ({ code: "incomplete", message: b.message }));

    let crossCheck: QuestionValidation["crossCheck"] = null;
    if (settings.crossCheckEnabled) {
      const c = checks?.find((x) => x.number === i + 1);
      if (!c) {
        flags.push({ code: "not_cross_checked", message: crossCheckError ? `Independent check failed: ${crossCheckError}` : "The independent check skipped this question." });
      } else {
        const agrees = answerAgrees(draft, c.answer);
        crossCheck = { answer: c.answer, agrees, confidence: c.confidence, ambiguous: c.ambiguous, issue: c.issue.trim() };
        if (!agrees) flags.push({ code: "answer_disagrees", message: `An independent check answered "${c.answer}", not the marked answer.` });
        if (c.ambiguous) flags.push({ code: "ambiguous", message: "The independent check found this question ambiguous." });
        if (c.confidence === "low") warnings.push({ field: "stem", message: "The independent check was unsure of its own answer." });
        if (c.issue.trim()) warnings.push({ field: "stem", message: `Checker's note: ${c.issue.trim()}` });
      }
    }

    const { data: similar } = await supabase.rpc("find_similar_questions", {
      p_topic_id: ctx.topicId, p_stem: draft.stem, p_exclude: null, p_threshold: 0.6,
    });
    const near = ((similar ?? []) as { id: string; stem: string; similarity: number }[]).map((s) => ({ id: s.id, stem: s.stem.slice(0, 160), similarity: s.similarity }));
    if (near.length) flags.push({ code: "possible_duplicate", message: `Very similar to ${near.length} existing question${near.length === 1 ? "" : "s"}.` });

    const status: QuestionStatus = flags.length ? "draft" : "ai_validated";
    const validation: QuestionValidation = {
      checkedAt: new Date().toISOString(),
      flags,
      warnings: warnings.map((w) => ({ code: w.field, message: w.message })),
      crossCheck,
      similar: near,
    };
    const { data: id, error } = await supabase.rpc("save_question", {
      p: {
        topic_id: draft.topicId,
        subtopic_id: draft.subtopicId,
        type: draft.type,
        difficulty: draft.difficulty,
        status,
        source: "ai",
        generation_job_id: opts.jobId,
        stem: draft.stem,
        diagram_svg: draft.diagramSvg,
        accepted_answers: draft.acceptedAnswers,
        explanation: draft.explanation,
        marks: draft.marks,
        estimated_seconds: draft.estimatedSeconds,
        learning_objective: draft.learningObjective,
        year_group: draft.yearGroup,
        options: draft.options.map((o) => ({ body: o.body, is_correct: o.isCorrect })),
        tags: [...new Set(draft.tags)],
        validation,
        note: "Generated by Claude",
      },
    });
    if (error || typeof id !== "string") {
      // 23505 = an identical question already exists in the topic.
      if (error?.code !== "23505") console.error("[jobs] couldn't save a generated question", error?.message);
      res.skipped++;
      continue;
    }
    res.ids.push(id);
    res.produced++;
    if (status === "ai_validated") res.validated++;
    else res.flagged++;
  }
  return res;
}

/* -------------------------- lesson batches --------------------------- */

async function runLessonBatch(supabase: Db, user: CurrentUser, row: JobRow, settings: AiSettings): Promise<BatchOutcome> {
  const out = emptyOutcome();
  const p = row.params as { level: "foundation" | "intermediate" | "advanced"; notes: string | null };
  const budget = await checkBudget(settings, estimateCost("lessons", 1, settings));
  if (!budget.ok) return { ...out, stop: budget.message };

  const { data: existing } = await supabase.from("lessons").select("title, sort_order").eq("topic_id", row.topic_id).order("sort_order");
  const lessonsSoFar = (existing ?? []) as { title: string; sort_order: number }[];
  const result = await generateLessons({
    model: settings.model,
    subject: row.subjects?.name ?? "",
    topic: row.topics?.name ?? "",
    topicDescription: row.topics?.description ?? null,
    subtopic: row.subtopics?.name ?? null,
    level: p.level,
    count: 1,
    notes: p.notes,
    existingTitles: lessonsSoFar.map((l) => l.title),
  });
  out.attempted = 1;
  out.cost += await logUsage({
    settings, purpose: "lesson_generation", usage: result.usage, ok: result.ok, error: result.ok ? null : result.message,
    jobId: row.id, actorId: user.id, itemsRequested: 1, itemsReturned: result.ok ? result.data.length : 0,
  });
  out.inputTokens += result.usage?.inputTokens ?? 0;
  out.outputTokens += result.usage?.outputTokens ?? 0;
  if (!result.ok) return { ...out, failed: true, error: result.message };

  const lesson = result.data[0];
  const { error } = await supabase.from("lessons").insert({
    topic_id: row.topic_id,
    subtopic_id: row.subtopic_id,
    title: lesson.title,
    summary: lesson.summary || null,
    body_md: lesson.bodyMd,
    estimated_minutes: lesson.estimatedMinutes,
    status: "draft",
    created_by: user.id,
    generation_job_id: row.id,
    sort_order: (lessonsSoFar.at(-1)?.sort_order ?? 0) + 1,
  });
  if (error) {
    console.error("[jobs] couldn't save a generated lesson", error.message);
    return { ...out, skipped: 1, failed: true, error: "Claude wrote the lesson but it couldn't be saved." };
  }
  return { ...out, produced: 1, validated: 1 };
}

/** Restarts a job that stopped (budget reached, AI switched off, or repeated failures). */
export async function resumeJob(id: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("generation_jobs")
    .update({ status: "queued", failed_batches: 0, last_error: null, finished_at: null, lease_until: null })
    .eq("id", id)
    .eq("status", "failed")
    .select("id");
  return Boolean(data?.length);
}

/* ------------------------ regenerating one question ------------------------ */

export type RegenerateResult = { ok: true; newId: string; validated: boolean } | { ok: false; message: string };

/**
 * "Regenerate individual questions" (spec §5B): Claude writes a replacement
 * using the same settings, it goes through the full validation pipeline, and
 * the old question is rejected (or archived) with a note pointing at the new one.
 */
export async function regenerateQuestion(user: CurrentUser, questionId: string, reason: string | null): Promise<RegenerateResult> {
  const supabase = await createClient();
  const { data: q } = await supabase
    .from("questions")
    .select("id, status, topic_id, subtopic_id, type, difficulty, marks, year_group, stem, generation_job_id, subjects(name), topics(name, description), subtopics(name)")
    .eq("id", questionId)
    .maybeSingle();
  if (!q) return { ok: false, message: "That question no longer exists." };
  if (q.status === "published" || q.status === "approved" || q.status === "archived") {
    return { ok: false, message: "Only questions that are still in review can be regenerated." };
  }

  const settings = await getAiSettings();
  const budget = await checkBudget(settings, estimateCost("questions", 1, settings));
  if (!budget.ok) return { ok: false, message: budget.message };

  const row = q as unknown as {
    status: QuestionStatus; topic_id: string; subtopic_id: string | null; type: QuestionType; difficulty: Difficulty;
    marks: number; year_group: number | null; stem: string; generation_job_id: string | null;
    subjects: { name: string } | null; topics: { name: string; description: string | null } | null; subtopics: { name: string } | null;
  };
  const result = await generateQuestions({
    model: settings.model,
    subject: row.subjects?.name ?? "",
    topic: row.topics?.name ?? "",
    topicDescription: row.topics?.description ?? null,
    subtopic: row.subtopics?.name ?? null,
    type: row.type,
    difficulty: row.difficulty,
    count: 1,
    marks: row.marks,
    yearGroup: row.year_group,
    explanation: "detailed",
    notes: `Write a replacement for this question, which a reviewer turned down: "${row.stem.slice(0, 400)}".${reason ? ` Reviewer's reason: ${reason}.` : ""} Make the new question clearly different and fix the problem.`,
    avoid: await recentStems(supabase, row.topic_id),
  });
  await logUsage({
    settings, purpose: "question_regeneration", usage: result.usage, ok: result.ok, error: result.ok ? null : result.message,
    jobId: row.generation_job_id, actorId: user.id, itemsRequested: 1, itemsReturned: result.ok ? result.data.length : 0,
  });
  if (!result.ok) return { ok: false, message: result.message };

  const saved = await validateAndSave(
    supabase, user, settings, result.data,
    { topicId: row.topic_id, subtopicId: row.subtopic_id, type: row.type, difficulty: row.difficulty, marks: row.marks, yearGroup: row.year_group },
    { jobId: row.generation_job_id, purpose: "question_cross_check" },
  );
  const newId = saved.ids[0];
  if (!newId) return { ok: false, message: "Claude's replacement wasn't usable (or duplicated an existing question). Please try again." };

  // Retire the old one: drafts can only be archived; others are rejected.
  const to = row.status === "draft" ? "archived" : "rejected";
  await supabase.rpc("set_question_status", {
    p_id: questionId,
    p_to: to,
    p_note: `Replaced by a regenerated question${reason ? `: ${reason}` : "."}`.slice(0, 500),
  });
  return { ok: true, newId, validated: saved.validated === 1 };
}

/* --------------------------------- reads --------------------------------- */

export type UsageLogEntry = {
  id: string; purpose: string; model: string; inputTokens: number; outputTokens: number; costUsd: number;
  ok: boolean; error: string | null; createdAt: string; jobId: string | null;
};

export async function listUsage(limit = 25): Promise<UsageLogEntry[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_usage_logs")
    .select("id, purpose, model, input_tokens, output_tokens, cost_usd, ok, error, created_at, job_id")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`Couldn't load AI usage: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: r.id, purpose: r.purpose, model: r.model, inputTokens: r.input_tokens, outputTokens: r.output_tokens,
    costUsd: Number(r.cost_usd), ok: r.ok, error: r.error, createdAt: r.created_at, jobId: r.job_id,
  }));
}

/** This month's totals, for the AI page (spec §6 usage dashboard; Phase 11 adds the full analytics). */
export async function monthSummary() {
  const supabase = await createClient();
  const start = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString();
  const { data, error } = await supabase.from("ai_usage_logs").select("cost_usd, input_tokens, output_tokens, ok").gte("created_at", start);
  if (error) throw new Error(`Couldn't load AI usage: ${error.message}`);
  const rows = data ?? [];
  return {
    calls: rows.length,
    failedCalls: rows.filter((r) => !r.ok).length,
    inputTokens: rows.reduce((a, r) => a + r.input_tokens, 0),
    outputTokens: rows.reduce((a, r) => a + r.output_tokens, 0),
    costUsd: rows.reduce((a, r) => a + Number(r.cost_usd), 0),
  };
}

export async function listJobLessons(jobId: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("lessons").select("id, title, status").eq("generation_job_id", jobId).order("created_at");
  return (data ?? []) as { id: string; title: string; status: "draft" | "published" }[];
}
