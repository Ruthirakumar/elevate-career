"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { writeAudit } from "@/lib/audit";
import { requireRole } from "@/lib/auth/session";
import { addDays, isIsoDate } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { fieldErrorsOf, type FormState } from "@/lib/validations/auth";
import { studyTaskSchema } from "@/lib/validations/planner";
import { getMyChild } from "@/services/family";
import { plannerError } from "@/services/study-planner";

/**
 * Planner writes. Each runs as the signed-in parent, so Row Level Security
 * (migration 0008) only allows changes to their own children's tasks; the
 * explicit child check here just gives a clearer message.
 */

async function parentFor(childId: unknown) {
  const parent = await requireRole("parent");
  const child = typeof childId === "string" ? await getMyChild(parent.id, childId) : null;
  return { parent, child, supabase: await createClient() };
}

/** A sensible title when the parent leaves it blank. */
async function defaultTitle(supabase: Awaited<ReturnType<typeof createClient>>, d: z.infer<typeof studyTaskSchema>) {
  if (d.title) return d.title;
  if (d.activity === "practice" && d.topicId) {
    const { data } = await supabase.from("topics").select("name").eq("id", d.topicId).maybeSingle();
    return data ? `Practise ${data.name}` : "Practice";
  }
  if (d.activity === "lesson" && d.lessonId) {
    const { data } = await supabase.from("lessons").select("title").eq("id", d.lessonId).maybeSingle();
    return data ? `Read: ${data.title}` : "Lesson";
  }
  if (d.activity === "mock" && d.mockExamId) {
    const { data } = await supabase.from("mock_exams").select("title").eq("id", d.mockExamId).maybeSingle();
    return data ? `Sit: ${data.title}` : "Mock exam";
  }
  return "Revision";
}

export async function saveTaskAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = Object.fromEntries(formData);
  const { parent, child, supabase } = await parentFor(raw.studentId);
  if (!child) return { message: "That child isn't linked to your account." };
  const taskId = z.uuid().safeParse(raw.id);
  const parsed = studyTaskSchema.safeParse(raw);
  if (!parsed.success) return { message: "Please fix the highlighted fields.", fieldErrors: fieldErrorsOf(parsed.error) };
  const d = parsed.data;

  const row = {
    student_id: child.id,
    activity: d.activity,
    topic_id: d.activity === "practice" || d.activity === "revision" ? d.topicId : null,
    lesson_id: d.activity === "lesson" ? d.lessonId : null,
    mock_exam_id: d.activity === "mock" ? d.mockExamId : null,
    // Lesson/mock tasks get their subject from the lesson or topic; revision may have none.
    subject_id: null,
    title: (await defaultTitle(supabase, d)).slice(0, 120),
    notes: d.notes,
    due_date: d.dueDate,
    target_questions: d.activity === "practice" ? (d.targetQuestions ?? 10) : null,
  };

  if (taskId.success) {
    const { data, error } = await supabase.from("study_tasks").update(row).eq("id", taskId.data).eq("student_id", child.id).select("id");
    if (error) return { message: plannerError(error) };
    if (!data?.length) return { message: "That task no longer exists." };
    await writeAudit({ actorId: parent.id, action: "study_task.update", entityType: "study_task", entityId: taskId.data, details: { student: child.id } });
  } else {
    const { data, error } = await supabase.from("study_tasks").insert(row).select("id").single();
    if (error) return { message: plannerError(error) };
    await writeAudit({ actorId: parent.id, action: "study_task.create", entityType: "study_task", entityId: data.id, details: { student: child.id, activity: d.activity } });
  }
  refresh();
  return { ok: true, message: taskId.success ? "Task updated." : "Task added." };
}

export async function deleteTaskAction(childId: string, taskId: string): Promise<{ ok: boolean; message?: string }> {
  const { parent, child, supabase } = await parentFor(childId);
  if (!child || !z.uuid().safeParse(taskId).success) return { ok: false, message: "Couldn't read that request." };
  const { data, error } = await supabase.from("study_tasks").delete().eq("id", taskId).eq("student_id", child.id).select("id");
  if (error) return { ok: false, message: plannerError(error) };
  if (!data?.length) return { ok: false, message: "That task no longer exists." };
  await writeAudit({ actorId: parent.id, action: "study_task.delete", entityType: "study_task", entityId: taskId, details: { student: child.id } });
  refresh();
  return { ok: true };
}

export async function setTaskDoneByParentAction(childId: string, taskId: string, done: boolean): Promise<{ ok: boolean; message?: string }> {
  const { child, supabase } = await parentFor(childId);
  if (!child || !z.uuid().safeParse(taskId).success) return { ok: false, message: "Couldn't read that request." };
  const { data, error } = await supabase
    .from("study_tasks")
    .update({ completed_at: done ? new Date().toISOString() : null })
    .eq("id", taskId)
    .eq("student_id", child.id)
    .select("id");
  if (error) return { ok: false, message: plannerError(error) };
  if (!data?.length) return { ok: false, message: "That task no longer exists." };
  refresh();
  return { ok: true };
}

/** Copies last week's tasks into this week (same weekdays), not ticked off. */
export async function copyPreviousWeekAction(childId: string, weekStart: string): Promise<{ ok: boolean; message: string }> {
  const { parent, child, supabase } = await parentFor(childId);
  if (!child || !isIsoDate(weekStart)) return { ok: false, message: "Couldn't read that request." };
  const from = addDays(weekStart, -7);
  const { data: prev, error } = await supabase
    .from("study_tasks")
    .select("activity, topic_id, lesson_id, mock_exam_id, subject_id, title, notes, due_date, target_questions")
    .eq("student_id", child.id)
    .gte("due_date", from)
    .lte("due_date", addDays(from, 6));
  if (error) return { ok: false, message: plannerError(error) };
  if (!prev?.length) return { ok: false, message: "There's nothing in last week's plan to copy." };
  const rows = prev.map((t) => ({ ...t, student_id: child.id, due_date: addDays(t.due_date, 7) }));
  const { error: insErr } = await supabase.from("study_tasks").insert(rows);
  if (insErr) return { ok: false, message: plannerError(insErr) };
  await writeAudit({ actorId: parent.id, action: "study_task.copy_week", entityType: "student_profile", entityId: child.id, details: { weekStart, count: rows.length } });
  refresh();
  return { ok: true, message: `Copied ${rows.length} ${rows.length === 1 ? "task" : "tasks"} from last week.` };
}
