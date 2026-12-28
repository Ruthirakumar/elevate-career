import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { QuestionFilters } from "@/lib/validations/question";
import {
  QUESTION_STATUSES,
  type Difficulty,
  type InventoryRow,
  type QuestionDetail,
  type QuestionStatus,
  type QuestionValidation,
  type QuestionSummary,
  type QuestionType,
  type Taxonomy,
} from "./types";

/**
 * Question bank reads for the admin area. Everything goes through the admin's
 * own session, so RLS (is_admin) decides access; non-admins get nothing.
 * Students will receive published questions through a dedicated function in
 * Phase 8 that never includes the answers.
 */

export const PAGE_SIZE = 25;

/** Escapes LIKE wildcards so a search for "50%" means the text "50%". */
function likePattern(q: string) {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/** Column filters for the current search, applied with .eq() / .ilike() by each query. */
function filterList(f: QuestionFilters, withStatus = true) {
  const eq: [string, string][] = [];
  if (f.subject) eq.push(["subject_id", f.subject]);
  if (f.topic) eq.push(["topic_id", f.topic]);
  if (f.difficulty) eq.push(["difficulty", f.difficulty]);
  if (f.type) eq.push(["type", f.type]);
  if (withStatus && f.status) eq.push(["status", f.status]);
  return { eq, like: f.q ? likePattern(f.q) : null };
}

type SummaryRow = {
  id: string; stem: string; type: QuestionType; difficulty: Difficulty; status: QuestionStatus;
  source: "manual" | "ai"; marks: number; updated_at: string;
  topics: { name: string } | null; subjects: { name: string; theme_key: string } | null;
};

export async function listQuestions(filters: QuestionFilters) {
  const supabase = await createClient();
  const page = filters.page ?? 1;
  const from = (page - 1) * PAGE_SIZE;
  const { eq, like } = filterList(filters);
  let query = supabase
    .from("questions")
    .select("id, stem, type, difficulty, status, source, marks, updated_at, topics(name), subjects(name, theme_key)", { count: "exact" });
  for (const [column, value] of eq) query = query.eq(column, value);
  if (like) query = query.ilike("stem", like);
  const { data, count, error } = await query
    .order("updated_at", { ascending: false })
    .order("id")
    .range(from, from + PAGE_SIZE - 1)
    .overrideTypes<SummaryRow[], { merge: false }>();
  if (error) throw new Error(`Couldn't load questions: ${error.message}`);

  const items: QuestionSummary[] = (data ?? []).map((r) => ({
    id: r.id,
    stem: r.stem,
    type: r.type,
    difficulty: r.difficulty,
    status: r.status,
    source: r.source,
    marks: r.marks,
    subjectName: r.subjects?.name ?? "",
    subjectThemeKey: r.subjects?.theme_key ?? "default",
    topicName: r.topics?.name ?? "",
    updatedAt: r.updated_at,
  }));
  return { items, total: count ?? 0, page, pageSize: PAGE_SIZE };
}

/** Number of questions in each status for the current filters (ignoring the status filter). */
export async function countByStatus(filters: QuestionFilters): Promise<Record<QuestionStatus, number>> {
  const supabase = await createClient();
  const { eq, like } = filterList(filters, false);
  const results = await Promise.all(
    QUESTION_STATUSES.map((status) => {
      let query = supabase.from("questions").select("id", { count: "exact", head: true }).eq("status", status);
      for (const [column, value] of eq) query = query.eq(column, value);
      if (like) query = query.ilike("stem", like);
      return query;
    }),
  );
  return Object.fromEntries(QUESTION_STATUSES.map((s, i) => [s, results[i].count ?? 0])) as Record<QuestionStatus, number>;
}

type DetailRow = {
  id: string; subject_id: string; topic_id: string; subtopic_id: string | null; type: QuestionType;
  difficulty: Difficulty; status: QuestionStatus; source: "manual" | "ai"; stem: string; diagram_svg: string | null;
  accepted_answers: string[]; explanation: string; marks: number; estimated_seconds: number;
  learning_objective: string | null; year_group: number | null; created_at: string; updated_at: string;
  published_at: string | null; generation_job_id: string | null; validation: QuestionValidation | null;
  subjects: { name: string; theme_key: string } | null;
  topics: { name: string } | null;
  subtopics: { name: string } | null;
  answer_options: { body: string; is_correct: boolean; sort_order: number }[];
  question_tags: { tag: string }[];
  question_reviews: {
    id: string; action: string; from_status: QuestionStatus | null; to_status: QuestionStatus;
    note: string | null; created_at: string; profiles: { display_name: string } | null;
  }[];
};

export async function getQuestion(id: string): Promise<QuestionDetail | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("questions")
    .select(
      `id, subject_id, topic_id, subtopic_id, type, difficulty, status, source, stem, diagram_svg, accepted_answers,
       explanation, marks, estimated_seconds, learning_objective, year_group, created_at, updated_at, published_at,
       generation_job_id, validation,
       subjects(name, theme_key), topics(name), subtopics(name),
       answer_options(body, is_correct, sort_order), question_tags(tag),
       question_reviews(id, action, from_status, to_status, note, created_at, profiles(display_name))`,
    )
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<DetailRow, { merge: false }>();
  if (error) {
    if (error.code === "22P02") return null; // not a uuid
    throw new Error(`Couldn't load the question: ${error.message}`);
  }
  if (!data) return null;
  return {
    id: data.id,
    subjectId: data.subject_id,
    topicId: data.topic_id,
    subtopicId: data.subtopic_id,
    type: data.type,
    difficulty: data.difficulty,
    status: data.status,
    source: data.source,
    stem: data.stem,
    diagramSvg: data.diagram_svg,
    acceptedAnswers: data.accepted_answers,
    explanation: data.explanation,
    marks: data.marks,
    estimatedSeconds: data.estimated_seconds,
    learningObjective: data.learning_objective,
    yearGroup: data.year_group,
    options: [...data.answer_options]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((o) => ({ body: o.body, isCorrect: o.is_correct })),
    tags: data.question_tags.map((t) => t.tag).sort(),
    subjectName: data.subjects?.name ?? "",
    subjectThemeKey: data.subjects?.theme_key ?? "default",
    topicName: data.topics?.name ?? "",
    subtopicName: data.subtopics?.name ?? null,
    createdAt: data.created_at,
    updatedAt: data.updated_at,
    publishedAt: data.published_at,
    generationJobId: data.generation_job_id,
    validation: data.validation,
    reviews: [...data.question_reviews]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((r) => ({
        id: r.id,
        action: r.action,
        fromStatus: r.from_status,
        toStatus: r.to_status,
        note: r.note,
        reviewerName: r.profiles?.display_name ?? null,
        createdAt: r.created_at,
      })),
  };
}

type TaxonomyRow = {
  id: string; name: string; sort_order: number;
  topics: { id: string; name: string; sort_order: number; subtopics: { id: string; name: string; sort_order: number }[] }[];
};

/** All subjects, topics and subtopics (admins also see hidden ones), in display order. */
export async function getTaxonomy(): Promise<Taxonomy> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("subjects")
    .select("id, name, sort_order, topics(id, name, sort_order, subtopics(id, name, sort_order))")
    .order("sort_order")
    .overrideTypes<TaxonomyRow[], { merge: false }>();
  if (error) throw new Error(`Couldn't load subjects: ${error.message}`);
  const bySort = <T extends { sort_order: number; name: string }>(a: T, b: T) => a.sort_order - b.sort_order || a.name.localeCompare(b.name);
  return (data ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    topics: [...s.topics].sort(bySort).map((t) => ({
      id: t.id,
      name: t.name,
      subtopics: [...t.subtopics].sort(bySort).map((st) => ({ id: st.id, name: st.name })),
    })),
  }));
}

type InventoryDbRow = {
  subject_id: string; subject_name: string; topic_id: string; topic_name: string; is_active: boolean;
  published: number; published_foundation: number; published_intermediate: number; published_advanced: number;
  approved: number; in_review: number; rejected: number;
};

export async function getInventory(): Promise<InventoryRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("question_inventory")
    .select("*")
    .order("subject_order")
    .order("topic_order")
    .overrideTypes<InventoryDbRow[], { merge: false }>();
  if (error) throw new Error(`Couldn't load the inventory: ${error.message}`);
  return (data ?? []).map((r) => ({
    subjectId: r.subject_id,
    subjectName: r.subject_name,
    topicId: r.topic_id,
    topicName: r.topic_name,
    isActive: r.is_active,
    published: Number(r.published),
    publishedByDifficulty: {
      foundation: Number(r.published_foundation),
      intermediate: Number(r.published_intermediate),
      advanced: Number(r.published_advanced),
    },
    approved: Number(r.approved),
    inReview: Number(r.in_review),
    rejected: Number(r.rejected),
  }));
}

export type SimilarQuestion = { id: string; stem: string; status: QuestionStatus; similarity: number };

/** Near-duplicates in the same topic (pg_trgm), best match first. */
export async function findSimilarQuestions(topicId: string, stem: string, excludeId?: string): Promise<SimilarQuestion[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("find_similar_questions", {
    p_topic_id: topicId,
    p_stem: stem,
    p_exclude: excludeId ?? null,
    p_threshold: 0.5,
  });
  if (error) throw new Error(`Couldn't check for duplicates: ${error.message}`);
  return (data as SimilarQuestion[] | null) ?? [];
}

/* ------------------------------ review queue ------------------------------ */

export type ReviewItem = QuestionSummary & {
  subtopicName: string | null;
  topicId: string;
  diagramSvg: string | null;
  options: { body: string; isCorrect: boolean }[];
  acceptedAnswers: string[];
  explanation: string;
  validation: QuestionValidation | null;
  generationJobId: string | null;
};

type ReviewRow = SummaryRow & {
  topic_id: string; diagram_svg: string | null; accepted_answers: string[]; explanation: string;
  validation: QuestionValidation | null; generation_job_id: string | null; subtopics: { name: string } | null;
  answer_options: { body: string; is_correct: boolean; sort_order: number }[];
};

export const REVIEW_PAGE_SIZE = 20;

/**
 * Questions waiting for a human (spec §5B step 9): AI-validated, pending
 * review, and AI drafts that failed a check. Flagged drafts come first.
 */
export async function listReviewQueue(opts: { jobId?: string; page?: number }) {
  const supabase = await createClient();
  const page = opts.page ?? 1;
  const from = (page - 1) * REVIEW_PAGE_SIZE;
  let query = supabase
    .from("questions")
    .select(
      `id, stem, type, difficulty, status, source, marks, updated_at, topic_id, diagram_svg, accepted_answers, explanation,
       validation, generation_job_id, topics(name), subjects(name, theme_key), subtopics(name),
       answer_options(body, is_correct, sort_order)`,
      { count: "exact" },
    )
    .or("status.in.(ai_validated,pending_review),and(status.eq.draft,source.eq.ai)");
  if (opts.jobId) query = query.eq("generation_job_id", opts.jobId);
  const { data, count, error } = await query
    .order("status", { ascending: true }) // enum order: draft (flagged) → ai_validated → pending_review
    .order("created_at", { ascending: true })
    .order("id")
    .range(from, from + REVIEW_PAGE_SIZE - 1)
    .overrideTypes<ReviewRow[], { merge: false }>();
  if (error) throw new Error(`Couldn't load the review queue: ${error.message}`);

  const items: ReviewItem[] = (data ?? []).map((r) => ({
    id: r.id,
    stem: r.stem,
    type: r.type,
    difficulty: r.difficulty,
    status: r.status,
    source: r.source,
    marks: r.marks,
    subjectName: r.subjects?.name ?? "",
    subjectThemeKey: r.subjects?.theme_key ?? "default",
    topicName: r.topics?.name ?? "",
    subtopicName: r.subtopics?.name ?? null,
    topicId: r.topic_id,
    updatedAt: r.updated_at,
    diagramSvg: r.diagram_svg,
    options: [...r.answer_options].sort((a, b) => a.sort_order - b.sort_order).map((o) => ({ body: o.body, isCorrect: o.is_correct })),
    acceptedAnswers: r.accepted_answers,
    explanation: r.explanation,
    validation: r.validation,
    generationJobId: r.generation_job_id,
  }));
  return { items, total: count ?? 0, page, pageSize: REVIEW_PAGE_SIZE };
}

export async function reviewQueueCount(): Promise<number> {
  const supabase = await createClient();
  const { count } = await supabase
    .from("questions")
    .select("id", { count: "exact", head: true })
    .or("status.in.(ai_validated,pending_review),and(status.eq.draft,source.eq.ai)");
  return count ?? 0;
}

/** Questions a generation job produced, newest first. */
export async function listJobQuestions(jobId: string): Promise<QuestionSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("questions")
    .select("id, stem, type, difficulty, status, source, marks, updated_at, topics(name), subjects(name, theme_key)")
    .eq("generation_job_id", jobId)
    .order("created_at", { ascending: false })
    .limit(500)
    .overrideTypes<SummaryRow[], { merge: false }>();
  if (error) throw new Error(`Couldn't load the job's questions: ${error.message}`);
  return (data ?? []).map((r) => ({
    id: r.id, stem: r.stem, type: r.type, difficulty: r.difficulty, status: r.status, source: r.source, marks: r.marks,
    subjectName: r.subjects?.name ?? "", subjectThemeKey: r.subjects?.theme_key ?? "default", topicName: r.topics?.name ?? "", updatedAt: r.updated_at,
  }));
}
