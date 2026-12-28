import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isMissingDbObject } from "@/lib/supabase/errors";
import type { Difficulty } from "@/services/questions/types";
import type { Attempt, AttemptSummary, Feedback } from "./types";

/**
 * Practice reads and writes. Everything runs as the signed-in student through
 * the database functions in migration 0006, which pick questions, hide answers
 * until they're given, and do the marking.
 */

type DbError = { code?: string; message: string };

/** Database errors raised by the practice functions are written for children; anything else is not. */
export function practiceError(e: DbError | null | undefined, fallback = "Something went wrong. Please try again."): string {
  if (!e) return fallback;
  if (["P0002", "22023", "23505", "55000", "54000", "42501"].includes(e.code ?? "")) return e.message;
  console.error("[practice]", e.code, e.message);
  return fallback;
}

/** Published questions per topic (all difficulties), for "ready to practise" badges. */
export async function practiceCounts(): Promise<Map<string, { total: number; byDifficulty: Partial<Record<Difficulty, number>> }>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("practice_question_counts");
  if (error) {
    if (isMissingDbObject(error)) return new Map(); // migration 0006 not applied yet
    throw new Error(`Couldn't load practice counts: ${error.message}`);
  }
  const m = new Map<string, { total: number; byDifficulty: Partial<Record<Difficulty, number>> }>();
  for (const r of (data ?? []) as { topic_id: string; difficulty: Difficulty; available: number }[]) {
    const e = m.get(r.topic_id) ?? { total: 0, byDifficulty: {} };
    e.total += r.available;
    e.byDifficulty[r.difficulty] = r.available;
    m.set(r.topic_id, e);
  }
  return m;
}

export async function startPractice(input: {
  topicId: string;
  count: number;
  difficulty: Difficulty | null;
  subtopicId: string | null;
  timeLimitSeconds: number | null;
}): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_practice", {
    p_topic: input.topicId,
    p_count: input.count,
    p_difficulty: input.difficulty,
    p_subtopic: input.subtopicId,
    p_time_limit_seconds: input.timeLimitSeconds,
  });
  if (error || !data) return { ok: false, message: practiceError(error) };
  return { ok: true, id: data as string };
}

export async function getAttempt(id: string): Promise<Attempt | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_attempt", { p_attempt: id });
  if (error) {
    if (error.code === "P0002" || error.code === "22P02") return null;
    throw new Error(`Couldn't load the practice session: ${error.message}`);
  }
  return data as Attempt;
}

export async function submitAnswer(input: {
  attemptId: string;
  questionId: string;
  optionId: string | null;
  text: string | null;
  seconds: number | null;
}): Promise<{ ok: true; feedback: Feedback } | { ok: false; message: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("submit_answer", {
    p_attempt: input.attemptId,
    p_question: input.questionId,
    p_option: input.optionId,
    p_text: input.text,
    p_seconds: input.seconds,
  });
  if (error || !data) return { ok: false, message: practiceError(error) };
  return { ok: true, feedback: data as Feedback };
}

export async function finishAttempt(id: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("finish_attempt", { p_attempt: id });
  return error ? { ok: false, message: practiceError(error) } : { ok: true };
}

export async function startRetry(id: string): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_retry", { p_attempt: id });
  if (error || !data) return { ok: false, message: practiceError(error) };
  return { ok: true, id: data as string };
}

type AttemptRow = {
  id: string; status: "in_progress" | "completed"; question_count: number; answered_count: number; correct_count: number;
  score: number; max_score: number; time_limit_seconds: number | null; retry_of: string | null; started_at: string;
  completed_at: string | null; topic_id: string; subjects: { name: string } | null; topics: { name: string } | null;
};

/** A student's recent sessions. RLS limits this to the student, their parent, or an admin. */
/** Null when migration 0006 isn't applied yet. */
export async function listAttempts(studentId: string, limit = 10): Promise<AttemptSummary[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("quiz_attempts")
    .select("id, status, question_count, answered_count, correct_count, score, max_score, time_limit_seconds, retry_of, started_at, completed_at, topic_id, subjects(name), topics(name)")
    .eq("student_id", studentId)
    .order("started_at", { ascending: false })
    .limit(limit)
    .overrideTypes<AttemptRow[], { merge: false }>();
  if (error) {
    if (isMissingDbObject(error)) return null;
    throw new Error(`Couldn't load practice history: ${error.message}`);
  }
  return (data ?? []).map((r) => ({
    id: r.id,
    subjectName: r.subjects?.name ?? "",
    topicName: r.topics?.name ?? "",
    topicId: r.topic_id,
    status: r.status,
    questionCount: r.question_count,
    answeredCount: r.answered_count,
    correctCount: r.correct_count,
    score: r.score,
    maxScore: r.max_score,
    timed: r.time_limit_seconds !== null,
    isRetry: r.retry_of !== null,
    startedAt: r.started_at,
    completedAt: r.completed_at,
  }));
}

export type PracticeTopic = {
  id: string; name: string; slug: string; description: string | null;
  subtopics: { id: string; name: string }[];
};
export type PracticeSubject = { id: string; name: string; slug: string; themeKey: string; topics: PracticeTopic[] };

type TopicListRow = {
  id: string; name: string; slug: string; description: string | null; sort_order: number;
  subtopics: { id: string; name: string; sort_order: number; is_active: boolean }[];
  subjects: { id: string; name: string; slug: string; theme_key: string; sort_order: number; is_active: boolean } | null;
};

/** Active subjects and topics, in curriculum order (RLS hides inactive ones from students). */
export async function listPracticeSubjects(): Promise<PracticeSubject[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("topics")
    .select("id, name, slug, description, sort_order, subtopics(id, name, sort_order, is_active), subjects!inner(id, name, slug, theme_key, sort_order, is_active)")
    .eq("is_active", true)
    .eq("subjects.is_active", true)
    .order("sort_order")
    .overrideTypes<TopicListRow[], { merge: false }>();
  if (error) throw new Error(`Couldn't load topics: ${error.message}`);
  const bySubject = new Map<string, PracticeSubject & { order: number }>();
  for (const t of data ?? []) {
    if (!t.subjects) continue;
    const s = bySubject.get(t.subjects.id) ?? {
      id: t.subjects.id, name: t.subjects.name, slug: t.subjects.slug, themeKey: t.subjects.theme_key, order: t.subjects.sort_order, topics: [],
    };
    s.topics.push({
      id: t.id, name: t.name, slug: t.slug, description: t.description,
      subtopics: t.subtopics.filter((x) => x.is_active).sort((a, b) => a.sort_order - b.sort_order).map((x) => ({ id: x.id, name: x.name })),
    });
    bySubject.set(s.id, s);
  }
  return [...bySubject.values()].sort((a, b) => a.order - b.order).map((s) => ({ id: s.id, name: s.name, slug: s.slug, themeKey: s.themeKey, topics: s.topics }));
}
