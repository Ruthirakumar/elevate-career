import "server-only";
import type { SubjectThemeKey } from "@/lib/subject-theme";
import type { StudentDashboard, SubjectProgress, WeakTopic } from "@/types/dashboard";

/**
 * Dashboard data for one student.
 *
 * NOT YET CONNECTED: there are no practice attempts until the question bank and
 * practice engine exist (Phases 6–8), so this returns illustrative numbers with
 * `isSample: true`, and every dashboard section shows a "Sample data" badge.
 * The numbers are deterministic per student, so each child looks consistent.
 * Phase 8 replaces the body with SQL reads from student_topic_stats,
 * quiz_attempts and exam_results; callers and UI stay the same.
 *
 * Callers must have authorised access to `studentId` (requireRole + ownership/RLS).
 */
export async function getStudentDashboard(studentId: string): Promise<StudentDashboard> {
  return sampleDashboard(studentId);
}

/* ------------------------------------------------------------------ */
/* Sample generator                                                    */
/* ------------------------------------------------------------------ */

const SUBJECTS: { key: SubjectThemeKey; name: string; topics: string[] }[] = [
  { key: "maths", name: "Mathematics", topics: ["Fractions", "Percentages", "Ratio", "Algebra", "Geometry", "Word problems", "Sequences", "Time"] },
  { key: "english", name: "English", topics: ["Comprehension", "Grammar", "Vocabulary", "Spelling", "Punctuation", "Cloze"] },
  { key: "verbal", name: "Verbal Reasoning", topics: ["Word relationships", "Letter sequences", "Codes", "Number sequences", "Classification"] },
  { key: "nonverbal", name: "Non-Verbal Reasoning", topics: ["Shape patterns", "Matrices", "Odd one out", "Rotations", "Reflections"] },
];

/** Small seeded PRNG (mulberry32) so each student's sample data is stable. */
function rng(seedText: string) {
  let seed = 0;
  for (const ch of seedText) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) | 0;
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleDashboard(studentId: string): StudentDashboard {
  const r = rng(studentId);
  const between = (lo: number, hi: number) => Math.round(lo + r() * (hi - lo));

  const subjects: SubjectProgress[] = SUBJECTS.map((s) => {
    const total = s.topics.length;
    const done = between(1, total - 1);
    return {
      key: s.key,
      name: s.name,
      progress: Math.round((done / total) * 100),
      accuracy: between(52, 92),
      topicsCompleted: done,
      topicsTotal: total,
      nextActivity: s.topics[done] ?? s.topics[0],
    };
  });

  const weakTopics: WeakTopic[] = SUBJECTS.flatMap((s) =>
    s.topics.map((topic) => ({
      subject: s.key,
      subjectName: s.name,
      topic,
      accuracy: between(35, 95),
      attempts: between(6, 40),
    })),
  )
    .filter((t) => t.accuracy < 65)
    .sort((a, b) => a.accuracy - b.accuracy)
    .slice(0, 4);

  const activity = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => {
    const minutes = between(10, 60);
    return { day, minutes, questions: Math.round(minutes * (0.4 + r() * 0.3)) };
  });

  const mockResults = Array.from({ length: 6 }, (_, i) => {
    const s = SUBJECTS[i % SUBJECTS.length];
    return { id: `m${i}`, label: `Mock ${i + 1}`, subjectName: s.name, score: Math.min(50, between(26, 36) + i * 2), outOf: 50 };
  });

  const averageAccuracy = Math.round(subjects.reduce((n, s) => n + s.accuracy, 0) / subjects.length);
  const lastMocks = mockResults.slice(-3);

  return {
    isSample: true,
    streakDays: between(2, 14),
    dailyTarget: { done: between(1, 4), goal: 5 },
    overallReadiness: Math.round(subjects.reduce((n, s) => n + s.progress, 0) / subjects.length),
    questionsThisWeek: activity.reduce((n, d) => n + d.questions, 0),
    minutesThisWeek: activity.reduce((n, d) => n + d.minutes, 0),
    averageAccuracy,
    accuracyTrend: between(-3, 9),
    averageMockScore: Math.round(lastMocks.reduce((n, m) => n + (m.score / m.outOf) * 100, 0) / lastMocks.length),
    subjects,
    weakTopics,
    tasks: [
      { id: "t1", subject: subjects[0].key, subjectName: subjects[0].name, title: `${subjects[0].nextActivity} practice`, due: "Today", progress: between(30, 80) },
      { id: "t2", subject: subjects[1].key, subjectName: subjects[1].name, title: `${subjects[1].nextActivity} quiz`, due: "Tomorrow", progress: between(0, 50) },
      { id: "t3", subject: subjects[2].key, subjectName: subjects[2].name, title: `${subjects[2].nextActivity}`, due: "Fri", progress: 0 },
    ],
    achievements: [
      { id: "a1", label: "First 100", kind: "star" },
      { id: "a2", label: "Mock star", kind: "trophy" },
      { id: "a3", label: "Topic master", kind: "book" },
      { id: "a4", label: "5-day streak", kind: "flame" },
    ],
    mockResults,
    activity,
  };
}
