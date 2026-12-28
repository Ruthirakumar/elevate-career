import type { Difficulty, QuestionType } from "@/services/questions/types";

/** What a student sees for one question. `reveal` is null until they answer it (or the session ends). */
export type PracticeQuestion = {
  id: string;
  position: number;
  type: QuestionType;
  stem: string;
  diagramSvg: string | null;
  marks: number;
  options: { id: string; body: string }[];
  answer: {
    selectedOptionId: string | null;
    selectedOptionBody: string | null;
    answerText: string | null;
    isCorrect: boolean;
    marksAwarded: number;
  } | null;
  reveal: { correctOptionId: string | null; acceptedAnswers: string[]; explanation: string } | null;
};

export type Attempt = {
  id: string;
  studentId: string;
  subjectId: string;
  topicId: string;
  subjectName: string;
  topicName: string;
  difficulty: Difficulty | null;
  status: "in_progress" | "completed";
  timeLimitSeconds: number | null;
  startedAt: string;
  completedAt: string | null;
  deadline: string | null;
  questionCount: number;
  answeredCount: number;
  correctCount: number;
  score: number;
  maxScore: number;
  retryOf: string | null;
  questions: PracticeQuestion[];
};

export type Feedback =
  | { timeUp: true }
  | {
      timeUp: false;
      isCorrect: boolean;
      marksAwarded: number;
      correctOptionId: string | null;
      acceptedAnswers: string[];
      explanation: string;
    };

export type AttemptSummary = {
  id: string;
  subjectName: string;
  topicName: string;
  topicId: string;
  status: "in_progress" | "completed";
  questionCount: number;
  answeredCount: number;
  correctCount: number;
  score: number;
  maxScore: number;
  timed: boolean;
  isRetry: boolean;
  startedAt: string;
  completedAt: string | null;
};

export const PRACTICE_COUNTS = [5, 10, 15, 20] as const;
export const TIME_LIMITS = [
  { value: "", label: "No timer" },
  { value: "300", label: "5 minutes" },
  { value: "600", label: "10 minutes" },
  { value: "900", label: "15 minutes" },
  { value: "1200", label: "20 minutes" },
] as const;

/** Whole-number percentage; 0 when nothing was possible. */
export const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
