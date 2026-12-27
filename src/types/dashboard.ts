import type { SubjectThemeKey } from "@/lib/subject-theme";

/** Shapes the dashboards render. The analytics service fills these from real data in Phase 8. */

export type SubjectProgress = {
  key: SubjectThemeKey;
  name: string;
  /** 0–100 share of topics mastered. */
  progress: number;
  /** 0–100 accuracy over recent answers. */
  accuracy: number;
  topicsCompleted: number;
  topicsTotal: number;
  nextActivity: string;
};

export type WeakTopic = {
  subject: SubjectThemeKey;
  subjectName: string;
  topic: string;
  accuracy: number;
  attempts: number;
};

export type StudyTask = {
  id: string;
  subject: SubjectThemeKey;
  subjectName: string;
  title: string;
  due: string;
  progress: number;
};

export type Achievement = { id: string; label: string; kind: "star" | "trophy" | "book" | "flame" };

export type MockResult = { id: string; label: string; subjectName: string; score: number; outOf: number };

export type ActivityDay = { day: string; minutes: number; questions: number };

export type StudentDashboard = {
  /** True while dashboards show illustrative numbers (no practice data yet). */
  isSample: boolean;
  streakDays: number;
  dailyTarget: { done: number; goal: number };
  overallReadiness: number;
  questionsThisWeek: number;
  minutesThisWeek: number;
  averageAccuracy: number;
  accuracyTrend: number;
  averageMockScore: number;
  subjects: SubjectProgress[];
  weakTopics: WeakTopic[];
  tasks: StudyTask[];
  achievements: Achievement[];
  mockResults: MockResult[];
  activity: ActivityDay[];
};
