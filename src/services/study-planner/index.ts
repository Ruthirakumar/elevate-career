import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isMissingDbObject } from "@/lib/supabase/errors";
import type { StudyTask } from "@/types/dashboard";

/**
 * Planner reads. Writes happen in the parent/student server actions through
 * the signed-in user's session, so Row Level Security (migration 0008) decides
 * what each person may change.
 */

type DbError = { code?: string; message: string };

/** Messages raised by the planner trigger/functions are written for parents and children. */
export function plannerError(e: DbError | null | undefined, fallback = "Something went wrong. Please try again."): string {
  if (!e) return fallback;
  if (["22023", "54000", "P0002", "42501"].includes(e.code ?? "")) return e.message;
  if (e.code === "23514") return "Some details don't fit. Please check the task and try again.";
  console.error("[planner]", e.code, e.message);
  return fallback;
}

/** Tasks due between two UK dates (inclusive). Null if migration 0008 isn't applied. */
export async function listTasks(studentId: string, from: string, to: string): Promise<StudyTask[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("student_tasks", { p_student: studentId, p_from: from, p_to: to });
  if (error) {
    if (error.code === "PGRST202" || error.code === "42883") return null;
    throw new Error(`Couldn't load the planner: ${error.message}`);
  }
  return (data ?? []) as StudyTask[];
}

export type PlannerOptions = {
  subjects: { id: string; name: string; themeKey: string; topics: { id: string; name: string }[] }[];
  lessons: { id: string; title: string; topicId: string }[];
  mocks: { id: string; title: string; timeLimitMinutes: number }[];
};

/** What a parent can put in a plan: active topics, published lessons and published mocks. */
export async function plannerOptions(): Promise<PlannerOptions> {
  const supabase = await createClient();
  const [subjects, lessons, mocks] = await Promise.all([
    supabase
      .from("subjects")
      .select("id, name, theme_key, sort_order, topics(id, name, sort_order, is_active)")
      .eq("is_active", true)
      .order("sort_order")
      .order("name"),
    supabase.from("lessons").select("id, title, topic_id").eq("status", "published").order("sort_order").order("title"),
    supabase.from("mock_exams").select("id, title, time_limit_minutes").eq("status", "published").order("title"),
  ]);
  if (subjects.error) throw new Error(`Couldn't load subjects: ${subjects.error.message}`);
  if (lessons.error) throw new Error(`Couldn't load lessons: ${lessons.error.message}`);
  // Mocks arrive with migration 0007; without it the planner simply offers none.
  if (mocks.error && !isMissingDbObject(mocks.error)) throw new Error(`Couldn't load mocks: ${mocks.error.message}`);

  type S = { id: string; name: string; theme_key: string; topics: { id: string; name: string; sort_order: number; is_active: boolean }[] };
  return {
    subjects: (subjects.data as unknown as S[]).map((s) => ({
      id: s.id,
      name: s.name,
      themeKey: s.theme_key,
      topics: s.topics
        .filter((t) => t.is_active)
        .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
        .map((t) => ({ id: t.id, name: t.name })),
    })),
    lessons: (lessons.data ?? []).map((l) => ({ id: l.id, title: l.title, topicId: l.topic_id })),
    mocks: (mocks.error ? [] : (mocks.data ?? [])).map((m) => ({ id: m.id, title: m.title, timeLimitMinutes: m.time_limit_minutes })),
  };
}
