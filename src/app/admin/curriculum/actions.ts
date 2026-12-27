"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { writeAudit } from "@/lib/audit";
import { generateLessons } from "@/services/ai/lessons";
import { getTopic, slugify } from "@/services/curriculum";
import { fieldErrorsOf, type FormState } from "@/lib/validations/auth";

/* Every action: admin check here + RLS (is_admin) on the admin's own session. */
async function adminContext() {
  const user = await requireRole("admin");
  return { user, supabase: await createClient() };
}

function refreshCurriculum() {
  revalidatePath("/admin/curriculum", "layout");
  revalidatePath("/admin/lessons", "layout");
  revalidatePath("/student", "layout");
  // Re-render the page the admin is on so lists update without a reload.
  refresh();
}

const id = z.uuid();
const optionalText = (max: number) =>
  z.string().trim().max(max, `Use ${max} characters or fewer.`).optional().transform((v) => v || null);
const checkbox = z.string().optional().transform((v) => v === "on" || v === "true");

const THEMES = ["maths", "english", "verbal", "nonverbal", "default"] as const;

/** Insert with a unique slug, adding -2, -3… on conflict. */
async function insertWithSlug(
  table: "subjects" | "topics",
  base: string,
  row: Record<string, unknown>,
) {
  const { supabase } = await adminContext();
  for (let n = 1; n <= 20; n++) {
    const slug = n === 1 ? base : `${base}-${n}`.slice(0, 60);
    const { data, error } = await supabase.from(table).insert({ ...row, slug }).select("id").single();
    if (!error) return { id: data.id as string, slug };
    if (error.code !== "23505") throw new Error(error.message);
  }
  throw new Error("Could not find a free slug");
}

async function nextSortOrder(table: "subjects" | "topics" | "subtopics" | "lessons", filter?: [string, string]) {
  const { supabase } = await adminContext();
  let q = supabase.from(table).select("sort_order").order("sort_order", { ascending: false }).limit(1);
  if (filter) q = q.eq(filter[0], filter[1]);
  const { data } = await q;
  return ((data?.[0]?.sort_order as number | undefined) ?? 0) + 1;
}

/** Move an item up or down among its siblings, renumbering them 1..n. */
async function move(
  table: "subjects" | "topics" | "subtopics" | "lessons",
  itemId: string,
  direction: "up" | "down",
  parent?: [string, string],
) {
  const { supabase } = await adminContext();
  let q = supabase.from(table).select("id").order("sort_order").order("created_at");
  if (parent) q = q.eq(parent[0], parent[1]);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const ids = (data ?? []).map((r) => r.id as string);
  const i = ids.indexOf(itemId);
  const j = direction === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await Promise.all(ids.map((rowId, index) => supabase.from(table).update({ sort_order: index + 1 }).eq("id", rowId)));
}

/* ------------------------------------------------------------------ */
/* Subjects                                                            */
/* ------------------------------------------------------------------ */

const subjectSchema = z.object({
  id: id.optional().or(z.literal("").transform(() => undefined)),
  name: z.string().trim().min(1, "Enter a name.").max(60, "Use 60 characters or fewer."),
  description: optionalText(300),
  themeKey: z.enum(THEMES, { error: "Choose a colour theme." }),
  isActive: checkbox,
});

export async function saveSubject(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, supabase } = await adminContext();
  const parsed = subjectSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };
  const { id: subjectId, name, description, themeKey, isActive } = parsed.data;

  if (subjectId) {
    const { error } = await supabase
      .from("subjects")
      .update({ name, description, theme_key: themeKey, is_active: isActive })
      .eq("id", subjectId);
    if (error) return { message: "Couldn't save the subject. Please try again." };
    await writeAudit({ actorId: user.id, action: "subject.update", entityType: "subject", entityId: subjectId, details: { name, isActive } });
  } else {
    const created = await insertWithSlug("subjects", slugify(name), {
      name, description, theme_key: themeKey, is_active: isActive, sort_order: await nextSortOrder("subjects"),
    });
    await writeAudit({ actorId: user.id, action: "subject.create", entityType: "subject", entityId: created.id, details: { name } });
  }
  refreshCurriculum();
  return { ok: true, message: subjectId ? "Subject saved." : `${name} added.` };
}

export async function moveSubject(formData: FormData) {
  await adminContext();
  await move("subjects", id.parse(formData.get("id")), formData.get("direction") === "up" ? "up" : "down");
  refreshCurriculum();
}

export async function setSubjectActive(formData: FormData) {
  const { user, supabase } = await adminContext();
  const subjectId = id.parse(formData.get("id"));
  const isActive = formData.get("active") === "true";
  await supabase.from("subjects").update({ is_active: isActive }).eq("id", subjectId);
  await writeAudit({ actorId: user.id, action: isActive ? "subject.show" : "subject.hide", entityType: "subject", entityId: subjectId });
  refreshCurriculum();
}

export async function deleteSubject(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, supabase } = await adminContext();
  const subjectId = id.parse(formData.get("id"));
  const { error } = await supabase.from("subjects").delete().eq("id", subjectId);
  if (error) {
    return {
      message: error.code === "23503"
        ? "This subject still has topics. Delete or move them first, or hide the subject instead."
        : "Couldn't delete the subject.",
    };
  }
  await writeAudit({ actorId: user.id, action: "subject.delete", entityType: "subject", entityId: subjectId });
  refreshCurriculum();
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Topics                                                              */
/* ------------------------------------------------------------------ */

const topicSchema = z.object({
  id: id.optional().or(z.literal("").transform(() => undefined)),
  subjectId: id,
  name: z.string().trim().min(1, "Enter a name.").max(80, "Use 80 characters or fewer."),
  description: optionalText(300),
  isActive: checkbox,
});

export async function saveTopic(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, supabase } = await adminContext();
  const parsed = topicSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };
  const { id: topicId, subjectId, name, description, isActive } = parsed.data;

  if (topicId) {
    const { error } = await supabase.from("topics").update({ name, description, is_active: isActive }).eq("id", topicId);
    if (error) return { message: "Couldn't save the topic. Please try again." };
    await writeAudit({ actorId: user.id, action: "topic.update", entityType: "topic", entityId: topicId, details: { name, isActive } });
  } else {
    const created = await insertWithSlug("topics", slugify(name), {
      subject_id: subjectId, name, description, is_active: isActive,
      sort_order: await nextSortOrder("topics", ["subject_id", subjectId]),
    });
    await writeAudit({ actorId: user.id, action: "topic.create", entityType: "topic", entityId: created.id, details: { name } });
  }
  refreshCurriculum();
  return { ok: true, message: topicId ? "Topic saved." : `${name} added.` };
}

export async function moveTopic(formData: FormData) {
  await adminContext();
  const subjectId = id.parse(formData.get("parentId"));
  await move("topics", id.parse(formData.get("id")), formData.get("direction") === "up" ? "up" : "down", ["subject_id", subjectId]);
  refreshCurriculum();
}

export async function setTopicActive(formData: FormData) {
  const { user, supabase } = await adminContext();
  const topicId = id.parse(formData.get("id"));
  const isActive = formData.get("active") === "true";
  await supabase.from("topics").update({ is_active: isActive }).eq("id", topicId);
  await writeAudit({ actorId: user.id, action: isActive ? "topic.show" : "topic.hide", entityType: "topic", entityId: topicId });
  refreshCurriculum();
}

export async function deleteTopic(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, supabase } = await adminContext();
  const topicId = id.parse(formData.get("id"));
  const { error } = await supabase.from("topics").delete().eq("id", topicId);
  if (error) {
    return {
      message: error.code === "23503"
        ? "This topic still has lessons or questions. Remove them first, or hide the topic instead."
        : "Couldn't delete the topic.",
    };
  }
  await writeAudit({ actorId: user.id, action: "topic.delete", entityType: "topic", entityId: topicId });
  refreshCurriculum();
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Subtopics                                                           */
/* ------------------------------------------------------------------ */

export async function addSubtopic(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, supabase } = await adminContext();
  const parsed = z
    .object({ topicId: id, name: z.string().trim().min(1, "Enter a name.").max(80, "Use 80 characters or fewer.") })
    .safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };

  const { topicId, name } = parsed.data;
  const { data, error } = await supabase
    .from("subtopics")
    .insert({ topic_id: topicId, name, sort_order: await nextSortOrder("subtopics", ["topic_id", topicId]) })
    .select("id")
    .single();
  if (error) {
    return error.code === "23505"
      ? { fieldErrors: { name: ["That subtopic already exists."] } }
      : { message: "Couldn't add the subtopic." };
  }
  await writeAudit({ actorId: user.id, action: "subtopic.create", entityType: "subtopic", entityId: data.id, details: { name } });
  refreshCurriculum();
  return { ok: true };
}

export async function deleteSubtopic(formData: FormData) {
  const { user, supabase } = await adminContext();
  const subtopicId = id.parse(formData.get("id"));
  await supabase.from("subtopics").delete().eq("id", subtopicId);
  await writeAudit({ actorId: user.id, action: "subtopic.delete", entityType: "subtopic", entityId: subtopicId });
  refreshCurriculum();
}

/* ------------------------------------------------------------------ */
/* Lessons                                                             */
/* ------------------------------------------------------------------ */

export async function createLesson(formData: FormData) {
  const { user, supabase } = await adminContext();
  const topicId = id.parse(formData.get("topicId"));
  const { data, error } = await supabase
    .from("lessons")
    .insert({
      topic_id: topicId,
      title: "Untitled lesson",
      status: "draft",
      created_by: user.id,
      sort_order: await nextSortOrder("lessons", ["topic_id", topicId]),
    })
    .select("id")
    .single();
  if (error) throw new Error(`Couldn't create the lesson: ${error.message}`);
  await writeAudit({ actorId: user.id, action: "lesson.create", entityType: "lesson", entityId: data.id });
  refreshCurriculum();
  redirect(`/admin/lessons/${data.id}`);
}

const generateSchema = z.object({
  topicId: id,
  subtopicId: id.optional().or(z.literal("").transform(() => undefined)),
  level: z.enum(["foundation", "intermediate", "advanced"]),
  count: z.coerce.number().int().min(1).max(3),
  notes: optionalText(1000),
});

/** Claude writes the lessons; they are saved as drafts for an admin to review and publish. */
export async function generateLessonDrafts(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, supabase } = await adminContext();
  const parsed = generateSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { message: "Check the options and try again." };
  const { topicId, subtopicId, level, count, notes } = parsed.data;

  const data = await getTopic({ id: topicId });
  if (!data) return { message: "That topic no longer exists." };
  const subtopic = data.topic.subtopics.find((s) => s.id === subtopicId);
  if (subtopicId && !subtopic) return { message: "That subtopic no longer exists." };

  const result = await generateLessons({
    subject: data.subject.name,
    topic: data.topic.name,
    topicDescription: data.topic.description,
    subtopic: subtopic?.name ?? null,
    level,
    count,
    notes,
    existingTitles: data.lessons.map((l) => l.title),
  });

  let lessonIds: string[] = [];
  let saveFailed = false;
  if (result.ok) {
    const firstOrder = await nextSortOrder("lessons", ["topic_id", topicId]);
    const { data: rows, error } = await supabase
      .from("lessons")
      .insert(
        result.lessons.map((l, i) => ({
          topic_id: topicId,
          subtopic_id: subtopic?.id ?? null,
          title: l.title,
          summary: l.summary || null,
          body_md: l.bodyMd,
          estimated_minutes: l.estimatedMinutes,
          status: "draft",
          created_by: user.id,
          sort_order: firstOrder + i,
        })),
      )
      .select("id");
    if (error) console.error("[lessons] could not save generated drafts", error.message);
    saveFailed = Boolean(error);
    lessonIds = (rows ?? []).map((r) => r.id as string);
  }

  // Recorded for failed runs too: they can still cost money.
  await writeAudit({
    actorId: user.id,
    action: result.ok && !saveFailed ? "lesson.generate" : "lesson.generate_failed",
    entityType: "topic",
    entityId: topicId,
    details: { level, requested: count, lessonIds, usage: result.usage },
  });

  if (!result.ok) return { message: result.message };
  if (saveFailed) return { message: "Claude wrote the lessons but they couldn't be saved. Please try again." };
  refreshCurriculum();
  return { ok: true, message: lessonIds.length === 1 ? "1 draft lesson saved." : `${lessonIds.length} draft lessons saved.` };
}

const lessonSchema = z.object({
  id,
  title: z.string().trim().min(1, "Enter a title.").max(120, "Use 120 characters or fewer."),
  summary: optionalText(300),
  subtopicId: id.optional().or(z.literal("").transform(() => undefined)),
  estimatedMinutes: z.coerce.number().int().min(1, "At least 1 minute.").max(120, "At most 120 minutes."),
  bodyMd: z.string().max(50000, "The lesson is too long (50,000 characters max)."),
  intent: z.enum(["save", "publish", "unpublish"]),
});

export async function saveLesson(_prev: FormState, formData: FormData): Promise<FormState> {
  const { user, supabase } = await adminContext();
  const parsed = lessonSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error) };
  const l = parsed.data;

  if (l.intent === "publish" && l.bodyMd.trim().length < 20) {
    return { fieldErrors: { bodyMd: ["Write the lesson before publishing it."] } };
  }

  const statusChange =
    l.intent === "publish"
      ? { status: "published", published_at: new Date().toISOString() }
      : l.intent === "unpublish"
        ? { status: "draft", published_at: null }
        : {};

  const { error } = await supabase
    .from("lessons")
    .update({
      title: l.title,
      summary: l.summary,
      subtopic_id: l.subtopicId ?? null,
      estimated_minutes: l.estimatedMinutes,
      body_md: l.bodyMd,
      ...statusChange,
    })
    .eq("id", l.id);
  if (error) return { message: "Couldn't save the lesson. Please try again." };

  await writeAudit({
    actorId: user.id,
    action: l.intent === "save" ? "lesson.update" : `lesson.${l.intent}`,
    entityType: "lesson",
    entityId: l.id,
  });
  refreshCurriculum();
  return {
    ok: true,
    message: l.intent === "publish" ? "Lesson published." : l.intent === "unpublish" ? "Lesson moved back to draft." : "Saved.",
  };
}

export async function deleteLesson(formData: FormData) {
  const { user, supabase } = await adminContext();
  const lessonId = id.parse(formData.get("id"));
  const topicId = id.parse(formData.get("topicId"));
  await supabase.from("lessons").delete().eq("id", lessonId);
  await writeAudit({ actorId: user.id, action: "lesson.delete", entityType: "lesson", entityId: lessonId });
  refreshCurriculum();
  redirect(`/admin/curriculum/topics/${topicId}`);
}

export async function moveLesson(formData: FormData) {
  await adminContext();
  const topicId = id.parse(formData.get("parentId"));
  await move("lessons", id.parse(formData.get("id")), formData.get("direction") === "up" ? "up" : "down", ["topic_id", topicId]);
  refreshCurriculum();
}
