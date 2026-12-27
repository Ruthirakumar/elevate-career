import "server-only";
import { createClient } from "@/lib/supabase/server";

/**
 * Curriculum reads. Everything goes through the signed-in user's session, so
 * RLS decides visibility: students see active subjects/topics and published
 * lessons; admins see everything.
 */

export type Subject = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  themeKey: string;
  sortOrder: number;
  isActive: boolean;
  topicCount: number;
};

export type Subtopic = { id: string; name: string; sortOrder: number; isActive: boolean };

export type LessonSummary = {
  id: string;
  title: string;
  summary: string | null;
  estimatedMinutes: number;
  status: "draft" | "published";
  subtopicId: string | null;
  sortOrder: number;
};

export type Topic = {
  id: string;
  subjectId: string;
  slug: string;
  name: string;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  subtopics: Subtopic[];
  lessonCount: number;
  publishedLessonCount: number;
};

export type Lesson = LessonSummary & {
  bodyMd: string;
  topic: { id: string; name: string; slug: string };
  subject: { id: string; name: string; slug: string; themeKey: string };
  subtopicName: string | null;
  updatedAt: string;
};

type SubjectRow = {
  id: string; slug: string; name: string; description: string | null; theme_key: string;
  sort_order: number; is_active: boolean; topics: { count: number }[];
};

function toSubject(r: SubjectRow): Subject {
  return {
    id: r.id, slug: r.slug, name: r.name, description: r.description, themeKey: r.theme_key,
    sortOrder: r.sort_order, isActive: r.is_active, topicCount: r.topics?.[0]?.count ?? 0,
  };
}

export async function listSubjects(): Promise<Subject[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("subjects")
    .select("id, slug, name, description, theme_key, sort_order, is_active, topics(count)")
    .order("sort_order")
    .order("name");
  if (error) throw new Error(`Could not load subjects: ${error.message}`);
  return (data as unknown as SubjectRow[]).map(toSubject);
}

type TopicRow = {
  id: string; subject_id: string; slug: string; name: string; description: string | null;
  sort_order: number; is_active: boolean;
  subtopics: { id: string; name: string; sort_order: number; is_active: boolean }[];
  lessons: { status: "draft" | "published" }[];
};

/** A subject with its topics, looked up by id (admin) or slug (student). */
export async function getSubjectWithTopics(by: { id: string } | { slug: string }) {
  const supabase = await createClient();
  let q = supabase
    .from("subjects")
    .select("id, slug, name, description, theme_key, sort_order, is_active, topics(count)");
  q = "id" in by ? q.eq("id", by.id) : q.eq("slug", by.slug);
  const { data: subjectRow, error } = await q.maybeSingle();
  if (error && error.code !== "22P02") throw new Error(`Could not load subject: ${error.message}`);
  if (!subjectRow) return null;

  const { data: topicRows, error: tErr } = await supabase
    .from("topics")
    .select("id, subject_id, slug, name, description, sort_order, is_active, subtopics(id, name, sort_order, is_active), lessons(status)")
    .eq("subject_id", subjectRow.id)
    .order("sort_order")
    .order("name");
  if (tErr) throw new Error(`Could not load topics: ${tErr.message}`);

  const topics: Topic[] = (topicRows as unknown as TopicRow[]).map((t) => ({
    id: t.id, subjectId: t.subject_id, slug: t.slug, name: t.name, description: t.description,
    sortOrder: t.sort_order, isActive: t.is_active,
    subtopics: [...t.subtopics]
      .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
      .map((s) => ({ id: s.id, name: s.name, sortOrder: s.sort_order, isActive: s.is_active })),
    lessonCount: t.lessons.length,
    publishedLessonCount: t.lessons.filter((l) => l.status === "published").length,
  }));

  return { subject: toSubject(subjectRow as unknown as SubjectRow), topics };
}

type LessonRow = {
  id: string; title: string; summary: string | null; estimated_minutes: number;
  status: "draft" | "published"; subtopic_id: string | null; sort_order: number;
};

/** A topic with its subject, subtopics and lessons. */
export async function getTopic(by: { id: string } | { subjectSlug: string; topicSlug: string }) {
  const supabase = await createClient();
  let q = supabase
    .from("topics")
    .select("id, subject_id, slug, name, description, sort_order, is_active, subtopics(id, name, sort_order, is_active), lessons(status), subjects!inner(id, slug, name, theme_key)");
  q = "id" in by ? q.eq("id", by.id) : q.eq("slug", by.topicSlug).eq("subjects.slug", by.subjectSlug);
  const { data, error } = await q.maybeSingle();
  if (error && error.code !== "22P02") throw new Error(`Could not load topic: ${error.message}`);
  if (!data) return null;

  const row = data as unknown as TopicRow & { subjects: { id: string; slug: string; name: string; theme_key: string } };
  const { data: lessonRows, error: lErr } = await supabase
    .from("lessons")
    .select("id, title, summary, estimated_minutes, status, subtopic_id, sort_order")
    .eq("topic_id", row.id)
    .order("sort_order")
    .order("created_at");
  if (lErr) throw new Error(`Could not load lessons: ${lErr.message}`);

  return {
    subject: { id: row.subjects.id, slug: row.subjects.slug, name: row.subjects.name, themeKey: row.subjects.theme_key },
    topic: {
      id: row.id, subjectId: row.subject_id, slug: row.slug, name: row.name, description: row.description,
      sortOrder: row.sort_order, isActive: row.is_active,
      subtopics: [...row.subtopics]
        .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
        .map((s) => ({ id: s.id, name: s.name, sortOrder: s.sort_order, isActive: s.is_active })),
      lessonCount: row.lessons.length,
      publishedLessonCount: row.lessons.filter((l) => l.status === "published").length,
    } satisfies Topic,
    lessons: (lessonRows as LessonRow[]).map((l) => ({
      id: l.id, title: l.title, summary: l.summary, estimatedMinutes: l.estimated_minutes,
      status: l.status, subtopicId: l.subtopic_id, sortOrder: l.sort_order,
    })) satisfies LessonSummary[],
  };
}

export async function getLesson(id: string): Promise<Lesson | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lessons")
    .select("id, title, summary, body_md, estimated_minutes, status, subtopic_id, sort_order, updated_at, subtopics(name), topics!inner(id, name, slug, subjects!inner(id, name, slug, theme_key))")
    .eq("id", id)
    .maybeSingle();
  if (error && error.code !== "22P02") throw new Error(`Could not load lesson: ${error.message}`);
  if (!data) return null;

  const r = data as unknown as LessonRow & {
    body_md: string; updated_at: string; subtopics: { name: string } | null;
    topics: { id: string; name: string; slug: string; subjects: { id: string; name: string; slug: string; theme_key: string } };
  };
  return {
    id: r.id, title: r.title, summary: r.summary, bodyMd: r.body_md, estimatedMinutes: r.estimated_minutes,
    status: r.status, subtopicId: r.subtopic_id, sortOrder: r.sort_order, updatedAt: r.updated_at,
    subtopicName: r.subtopics?.name ?? null,
    topic: { id: r.topics.id, name: r.topics.name, slug: r.topics.slug },
    subject: { id: r.topics.subjects.id, name: r.topics.subjects.name, slug: r.topics.subjects.slug, themeKey: r.topics.subjects.theme_key },
  };
}

/** URL-safe slug from a display name. */
export function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "") || "item";
}
