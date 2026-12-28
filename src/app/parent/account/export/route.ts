import { NextResponse } from "next/server";
import { writeAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/session";
import { isMissingDbObject } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

/**
 * UK GDPR right of access: everything Elevate holds about a parent and their
 * children, as JSON. Read with the parent's own session, so Row Level Security
 * limits it to their family. Question text isn't included (it's shared
 * content, not personal data); answers reference questions by id.
 */
export async function GET() {
  const parent = await requireRole("parent");
  const sb = await createClient();

  const { data: account } = await sb.from("profiles").select("id, display_name, role, created_at").eq("id", parent.id).single();
  const { data: { user } } = await sb.auth.getUser();
  const { data: links } = await sb
    .from("parent_students")
    .select("created_at, student_profiles(id, username, year_group, target_region, avatar_key, created_at, profiles(display_name))")
    .eq("parent_id", parent.id);

  const ids = (links ?? []).map((l) => (l.student_profiles as unknown as { id: string } | null)?.id).filter((x): x is string => !!x);

  const table = async (name: string, cols: string) => {
    if (!ids.length) return [];
    const { data, error } = await sb.from(name).select(cols).in("student_id", ids).limit(50000);
    if (error) return isMissingDbObject(error) ? [] : [{ error: "Couldn't export this section." }];
    return data ?? [];
  };

  const body = {
    exportedAt: new Date().toISOString(),
    about: "Everything Elevate stores about your account and your children. Questions are referenced by id.",
    account: { ...account, email: user?.email ?? null },
    children: (links ?? []).map((l) => ({ linkedAt: l.created_at, ...(l.student_profiles as object) })),
    practiceSessions: await table("quiz_attempts", "id, student_id, topic_id, difficulty, status, question_count, correct_count, score, max_score, started_at, completed_at"),
    practiceAnswers: await table("student_answers", "attempt_id, student_id, question_id, selected_option_body, answer_text, is_correct, marks_awarded, time_spent_seconds, answered_at"),
    topicProgress: await table("student_topic_stats", "student_id, topic_id, answered, correct, last_answered_at"),
    mockSittings: await table("mock_attempts", "id, student_id, mock_exam_id, status, started_at, submitted_at, question_count, correct_count, score, max_score"),
    mockAnswers: await table("mock_answers", "attempt_id, student_id, question_id, selected_option_body, answer_text, flagged, is_correct, marks_awarded"),
    studyTasks: await table("study_tasks", "id, student_id, activity, title, notes, due_date, target_questions, completed_at, created_at"),
  };

  await writeAudit({ actorId: parent.id, action: "account.export", entityType: "profile", entityId: parent.id, details: { children: ids.length } });
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="elevate-data-${new Date().toISOString().slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
}
