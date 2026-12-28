/**
 * Shapes the dashboards render. They come from `student_overview()` (migration
 * 0008), which computes them from real practice, mock and planner data.
 */

export type StudyActivity = "practice" | "lesson" | "mock" | "revision";

export const ACTIVITY_LABEL: Record<StudyActivity, string> = {
  practice: "Practice",
  lesson: "Lesson",
  mock: "Mock exam",
  revision: "Revision",
};

export type LearningSettings = {
  weakThreshold: number;
  weakMinAnswers: number;
  masteryThreshold: number;
  masteryMinAnswers: number;
  dailyTarget: number;
};

export type SubjectProgress = {
  id: string;
  name: string;
  themeKey: string;
  topicsTotal: number;
  topicsMastered: number;
  topicsStarted: number;
  /** null until the student has answered something in this subject. */
  accuracy: number | null;
  nextTopic: { topicId: string; name: string } | null;
};

export type WeakTopic = {
  topicId: string;
  topic: string;
  subjectName: string;
  themeKey: string;
  accuracy: number;
  answered: number;
};

export type Recommendation = {
  topicId: string;
  topic: string;
  subjectName: string;
  themeKey: string;
  /** weak = below the accuracy bar; stale = not practised for two weeks; new = not started. */
  reason: "weak" | "stale" | "new";
  accuracy: number | null;
};

export type ActivityDay = { date: string; questions: number; minutes: number };

export type PracticeSummary = {
  id: string;
  completedAt: string;
  score: number;
  maxScore: number;
  correct: number;
  questions: number;
  topic: string;
  subjectName: string;
  themeKey: string;
};

export type MockSummaryRow = {
  id: string;
  submittedAt: string;
  score: number;
  maxScore: number;
  correct: number;
  questions: number;
  title: string;
};

export type StudyTask = {
  id: string;
  activity: StudyActivity;
  title: string;
  notes: string | null;
  dueDate: string;
  subjectName: string | null;
  themeKey: string | null;
  topicId: string | null;
  topic: string | null;
  lessonId: string | null;
  mockExamId: string | null;
  targetQuestions: number | null;
  completedAt: string | null;
  progress: number;
};

export type StudentOverview = {
  generatedAt: string;
  /** UK date, YYYY-MM-DD. */
  today: string;
  /** Monday of the current UK week, YYYY-MM-DD. */
  weekStart: string;
  settings: LearningSettings;
  totals: {
    answered: number;
    correct: number;
    accuracy: number | null;
    questionsThisWeek: number;
    minutesThisWeek: number;
    accuracyLast7: number | null;
    accuracyPrev7: number | null;
    practiceSessions: number;
    mocksTaken: number;
    tasksDone: number;
  };
  streakDays: number;
  doneToday: number;
  subjects: SubjectProgress[];
  weakTopics: WeakTopic[];
  recommendations: Recommendation[];
  activity: ActivityDay[];
  practice: PracticeSummary[];
  mocks: MockSummaryRow[];
  tasks: StudyTask[];
};

export type Achievement = {
  id: string;
  label: string;
  kind: "star" | "trophy" | "book" | "flame";
  earned: boolean;
  hint: string;
};
