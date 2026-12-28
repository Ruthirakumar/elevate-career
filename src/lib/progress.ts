import type { Achievement, StudentOverview, StudyTask } from "@/types/dashboard";

/** Values derived from a student overview, shared by server and client components. */

/* ---------------------------- derived values ---------------------------- */

/** Share of all topics mastered, 0–100. */
export function overallProgress(o: StudentOverview): number {
  const total = o.subjects.reduce((n, s) => n + s.topicsTotal, 0);
  const done = o.subjects.reduce((n, s) => n + s.topicsMastered, 0);
  return total ? Math.round((100 * done) / total) : 0;
}

export function subjectProgress(s: { topicsTotal: number; topicsMastered: number }): number {
  return s.topicsTotal ? Math.round((100 * s.topicsMastered) / s.topicsTotal) : 0;
}

/** Change in accuracy, last 7 days vs the 7 before; null without data in both. */
export function accuracyTrend(o: StudentOverview): number | null {
  const { accuracyLast7: a, accuracyPrev7: b } = o.totals;
  return a == null || b == null ? null : a - b;
}

/** Average percentage over the latest three mocks; null if none sat. */
export function averageMockScore(o: StudentOverview): number | null {
  const last = o.mocks.slice(0, 3);
  if (!last.length) return null;
  return Math.round(last.reduce((n, m) => n + (m.maxScore ? (100 * m.score) / m.maxScore : 0), 0) / last.length);
}

export function achievements(o: StudentOverview): Achievement[] {
  const mastered = o.subjects.reduce((n, s) => n + s.topicsMastered, 0);
  return [
    { id: "first", label: "First practice", kind: "star", earned: o.totals.practiceSessions > 0, hint: "Finish a practice session" },
    { id: "hundred", label: "100 questions", kind: "star", earned: o.totals.answered >= 100, hint: `${Math.min(o.totals.answered, 100)} of 100 answered` },
    { id: "mock", label: "Mock taker", kind: "trophy", earned: o.totals.mocksTaken > 0, hint: "Sit a mock exam" },
    { id: "master", label: "Topic master", kind: "book", earned: mastered > 0, hint: `Reach ${o.settings.masteryThreshold}% in a topic` },
    { id: "streak", label: "5-day streak", kind: "flame", earned: o.streakDays >= 5, hint: `${o.streakDays} of 5 days` },
    { id: "planner", label: "Planner pro", kind: "trophy", earned: o.totals.tasksDone >= 10, hint: `${Math.min(o.totals.tasksDone, 10)} of 10 tasks done` },
  ];
}

const DAY = 86_400_000;

/** "Today", "Tomorrow", "Yesterday", weekday, or a short date, relative to the UK date `today`. */
export function dueLabel(dueDate: string, today: string): string {
  const diff = Math.round((Date.parse(dueDate) - Date.parse(today)) / DAY);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff === -1) return "Yesterday";
  const d = new Date(`${dueDate}T12:00:00Z`);
  if (diff > 1 && diff < 7) return d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
}

export function isOverdue(t: StudyTask, today: string): boolean {
  return !t.completedAt && t.dueDate < today;
}

/** Where a student goes to do a task. */
export function taskHref(t: StudyTask): string | null {
  if (t.activity === "practice" && t.topicId) return `/student/practice/topic/${t.topicId}`;
  if (t.activity === "lesson" && t.lessonId) return `/student/lessons/${t.lessonId}`;
  if (t.activity === "mock" && t.mockExamId) return `/student/mocks/${t.mockExamId}`;
  return null;
}

export function weekdayShort(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" });
}
