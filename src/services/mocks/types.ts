import type { QuestionType } from "@/services/questions/types";

export type MockStatus = "draft" | "published" | "archived";

export const MOCK_STATUS_LABEL: Record<MockStatus, string> = { draft: "Draft", published: "Published", archived: "Archived" };
export const MOCK_STATUS_BADGE: Record<MockStatus, "outline" | "success" | "secondary"> = {
  draft: "outline",
  published: "success",
  archived: "secondary",
};

export type MockSummary = {
  id: string;
  title: string;
  status: MockStatus;
  timeLimitMinutes: number;
  yearGroup: number | null;
  questionCount: number;
  sittings: number;
  updatedAt: string;
};

export type MockPaperQuestion = {
  id: string;
  position: number;
  stem: string;
  type: QuestionType;
  difficulty: string;
  status: string;
  marks: number;
  subjectName: string;
  topicName: string;
};

export type MockDetail = Omit<MockSummary, "questionCount" | "sittings"> & {
  instructions: string;
  sittings: number;
  questions: MockPaperQuestion[];
};

export type AvailableMock = {
  id: string;
  title: string;
  instructions: string;
  timeLimitMinutes: number;
  questionCount: number;
  subjects: string[];
  openAttemptId: string | null;
  lastAttemptId: string | null;
  lastScore: number | null;
  lastMax: number | null;
  lastSubmittedAt: string | null;
};

export type MockQuestion = {
  id: string;
  position: number;
  type: QuestionType;
  stem: string;
  diagramSvg: string | null;
  marks: number;
  subjectName: string;
  topicName: string;
  options: { id: string; body: string }[];
  answer: {
    selectedOptionId: string | null;
    selectedOptionBody: string | null;
    answerText: string | null;
    flagged: boolean;
    isCorrect: boolean | null;
    marksAwarded: number | null;
  } | null;
  reveal: { correctOptionId: string | null; acceptedAnswers: string[]; explanation: string } | null;
};

export type MockAttempt = {
  id: string;
  mockExamId: string;
  studentId: string;
  title: string;
  instructions: string;
  status: "in_progress" | "submitted";
  startedAt: string;
  deadline: string;
  submittedAt: string | null;
  questionCount: number;
  answeredCount: number | null;
  correctCount: number | null;
  score: number | null;
  maxScore: number;
  questions: MockQuestion[];
  bySubject: { name: string; themeKey: string; total: number; correct: number; score: number; maxScore: number }[] | null;
  byTopic: { topicId: string; name: string; subjectName: string; total: number; correct: number }[] | null;
};

export type MockAttemptSummary = {
  id: string;
  mockExamId: string;
  title: string;
  status: "in_progress" | "submitted";
  questionCount: number;
  correctCount: number | null;
  score: number | null;
  maxScore: number;
  startedAt: string;
  submittedAt: string | null;
};
