import "server-only";
import { createClient } from "@/lib/supabase/server";
import { isMissingDbObject } from "@/lib/supabase/errors";
import { practiceError } from "@/services/quizzes";
import type { Difficulty, QuestionStatus, QuestionType } from "@/services/questions/types";
import type {
  AvailableMock, MockAttempt, MockAttemptSummary, MockDetail, MockPaperQuestion, MockStatus, MockSummary,
} from "./types";

/* ------------------------------- admin ------------------------------- */

type MockRow = {
  id: string; title: string; instructions: string; status: MockStatus; time_limit_minutes: number; year_group: number | null;
  updated_at: string; mock_exam_questions: { count: number }[]; mock_attempts: { count: number }[];
};

/** Null when migration 0007 isn't applied yet. */
export async function listMocks(): Promise<MockSummary[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("mock_exams")
    .select("id, title, instructions, status, time_limit_minutes, year_group, updated_at, mock_exam_questions(count), mock_attempts(count)")
    .order("updated_at", { ascending: false })
    .overrideTypes<MockRow[], { merge: false }>();
  if (error) {
    if (isMissingDbObject(error)) return null;
    throw new Error(`Couldn't load mock exams: ${error.message}`);
  }
  return (data ?? []).map((r) => ({
    id: r.id, title: r.title, status: r.status, timeLimitMinutes: r.time_limit_minutes, yearGroup: r.year_group,
    questionCount: r.mock_exam_questions?.[0]?.count ?? 0, sittings: r.mock_attempts?.[0]?.count ?? 0, updatedAt: r.updated_at,
  }));
}

type PaperRow = {
  position: number;
  questions: { id: string; stem: string; type: QuestionType; difficulty: string; status: string; marks: number; subjects: { name: string } | null; topics: { name: string } | null } | null;
};

export async function getMock(id: string): Promise<MockDetail | null> {
  const supabase = await createClient();
  const { data: m, error } = await supabase
    .from("mock_exams")
    .select("id, title, instructions, status, time_limit_minutes, year_group, updated_at, mock_attempts(count)")
    .eq("id", id)
    .maybeSingle()
    .overrideTypes<Omit<MockRow, "mock_exam_questions"> | null, { merge: false }>();
  if (error && error.code !== "22P02") throw new Error(`Couldn't load the mock: ${error.message}`);
  if (!m) return null;
  const { data: paper, error: pErr } = await supabase
    .from("mock_exam_questions")
    .select("position, questions(id, stem, type, difficulty, status, marks, subjects(name), topics(name))")
    .eq("mock_exam_id", id)
    .order("position")
    .overrideTypes<PaperRow[], { merge: false }>();
  if (pErr) throw new Error(`Couldn't load the mock's questions: ${pErr.message}`);
  return {
    id: m.id, title: m.title, instructions: m.instructions, status: m.status, timeLimitMinutes: m.time_limit_minutes,
    yearGroup: m.year_group, updatedAt: m.updated_at, sittings: m.mock_attempts?.[0]?.count ?? 0,
    questions: (paper ?? []).filter((p) => p.questions).map((p) => ({
      id: p.questions!.id, position: p.position, stem: p.questions!.stem, type: p.questions!.type, difficulty: p.questions!.difficulty,
      status: p.questions!.status, marks: p.questions!.marks, subjectName: p.questions!.subjects?.name ?? "", topicName: p.questions!.topics?.name ?? "",
    })),
  };
}

export type PickerFilters = { subject?: string; topic?: string; difficulty?: Difficulty; q?: string };
type PickRow = { id: string; stem: string; type: QuestionType; difficulty: string; status: QuestionStatus; marks: number; subjects: { name: string } | null; topics: { name: string } | null };

/** Approved and published questions an admin can add to a mock. */
export async function listPickableQuestions(f: PickerFilters, exclude: string[]): Promise<MockPaperQuestion[]> {
  const supabase = await createClient();
  let q = supabase
    .from("questions")
    .select("id, stem, type, difficulty, status, marks, subjects(name), topics(name)")
    .in("status", ["approved", "published"])
    .order("updated_at", { ascending: false })
    .limit(40 + exclude.length);
  if (f.subject) q = q.eq("subject_id", f.subject);
  if (f.topic) q = q.eq("topic_id", f.topic);
  if (f.difficulty) q = q.eq("difficulty", f.difficulty);
  if (f.q) q = q.ilike("stem", `%${f.q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
  const { data, error } = await q.overrideTypes<PickRow[], { merge: false }>();
  if (error) throw new Error(`Couldn't load questions: ${error.message}`);
  const skip = new Set(exclude);
  return (data ?? []).filter((r) => !skip.has(r.id)).slice(0, 40).map((r, i) => ({
    id: r.id, position: i + 1, stem: r.stem, type: r.type, difficulty: r.difficulty, status: r.status, marks: r.marks,
    subjectName: r.subjects?.name ?? "", topicName: r.topics?.name ?? "",
  }));
}

/* ------------------------------ students ----------------------------- */

type AvailableRow = {
  id: string; title: string; instructions: string; time_limit_minutes: number; question_count: number; subjects: string[] | null;
  open_attempt: string | null; last_attempt: string | null; last_score: number | null; last_max: number | null; last_submitted_at: string | null;
};

export async function availableMocks(): Promise<AvailableMock[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("available_mocks");
  if (error) {
    if (isMissingDbObject(error)) return [];
    throw new Error(`Couldn't load mock exams: ${error.message}`);
  }
  return ((data ?? []) as AvailableRow[]).filter((r) => r.question_count > 0).map((r) => ({
    id: r.id, title: r.title, instructions: r.instructions, timeLimitMinutes: r.time_limit_minutes, questionCount: r.question_count,
    subjects: (r.subjects ?? []).sort(), openAttemptId: r.open_attempt, lastAttemptId: r.last_attempt, lastScore: r.last_score,
    lastMax: r.last_max, lastSubmittedAt: r.last_submitted_at,
  }));
}

export async function startMock(id: string): Promise<{ ok: true; id: string } | { ok: false; message: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("start_mock", { p_mock: id });
  if (error || !data) return { ok: false, message: practiceError(error) };
  return { ok: true, id: data as string };
}

export async function getMockAttempt(id: string): Promise<MockAttempt | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_mock_attempt", { p_attempt: id });
  if (error) {
    if (error.code === "P0002" || error.code === "22P02") return null;
    throw new Error(`Couldn't load the mock exam: ${error.message}`);
  }
  return data as MockAttempt;
}

export async function saveMockAnswer(input: {
  attemptId: string; questionId: string; optionId: string | null; text: string | null; flagged: boolean;
}): Promise<{ ok: true; timeUp: boolean } | { ok: false; message: string }> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_mock_answer", {
    p_attempt: input.attemptId, p_question: input.questionId, p_option: input.optionId, p_text: input.text, p_flagged: input.flagged,
  });
  if (error || !data) return { ok: false, message: practiceError(error, "Your answer wasn't saved. Check your connection and try again.") };
  return { ok: true, timeUp: (data as { timeUp: boolean }).timeUp };
}

export async function submitMock(id: string): Promise<{ ok: true } | { ok: false; message: string }> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("submit_mock", { p_attempt: id });
  return error ? { ok: false, message: practiceError(error) } : { ok: true };
}

type SittingRow = {
  id: string; mock_exam_id: string; status: "in_progress" | "submitted"; question_count: number; correct_count: number | null;
  score: number | null; max_score: number; started_at: string; submitted_at: string | null; mock_exams: { title: string } | null;
};

export async function listMockAttempts(studentId: string, limit = 10): Promise<MockAttemptSummary[] | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("mock_attempts")
    .select("id, mock_exam_id, status, question_count, correct_count, score, max_score, started_at, submitted_at, mock_exams(title)")
    .eq("student_id", studentId)
    .order("started_at", { ascending: false })
    .limit(limit)
    .overrideTypes<SittingRow[], { merge: false }>();
  if (error) {
    if (isMissingDbObject(error)) return null;
    throw new Error(`Couldn't load mock history: ${error.message}`);
  }
  return (data ?? []).map((r) => ({
    id: r.id, mockExamId: r.mock_exam_id, title: r.mock_exams?.title ?? "Mock exam", status: r.status, questionCount: r.question_count,
    correctCount: r.correct_count, score: r.score, maxScore: r.max_score, startedAt: r.started_at, submittedAt: r.submitted_at,
  }));
}
