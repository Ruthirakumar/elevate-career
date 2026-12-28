/**
 * Question bank types and labels. Safe to import from client components.
 * Mirrors migration 0004 (enums, lifecycle and readiness rules).
 */

export const QUESTION_STATUSES = [
  "draft",
  "ai_validated",
  "pending_review",
  "approved",
  "published",
  "rejected",
  "archived",
] as const;
export type QuestionStatus = (typeof QUESTION_STATUSES)[number];

export const QUESTION_TYPES = ["multiple_choice", "true_false", "numerical", "text", "sequence", "visual"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const DIFFICULTIES = ["foundation", "intermediate", "advanced"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export type QuestionSource = "manual" | "ai";

export const STATUS_LABEL: Record<QuestionStatus, string> = {
  draft: "Draft",
  ai_validated: "AI validated",
  pending_review: "Pending review",
  approved: "Approved",
  published: "Published",
  rejected: "Rejected",
  archived: "Archived",
};

export const STATUS_BADGE: Record<QuestionStatus, "outline" | "info" | "warning" | "purple" | "success" | "destructive" | "secondary"> = {
  draft: "outline",
  ai_validated: "info",
  pending_review: "warning",
  approved: "purple",
  published: "success",
  rejected: "destructive",
  archived: "secondary",
};

export const TYPE_LABEL: Record<QuestionType, string> = {
  multiple_choice: "Multiple choice",
  true_false: "True or false",
  numerical: "Numerical answer",
  text: "Text answer",
  sequence: "Sequence",
  visual: "Visual reasoning",
};

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  foundation: "Foundation",
  intermediate: "Intermediate",
  advanced: "Advanced",
};

/** Types answered by picking an option; the rest use accepted answers. */
export const OPTION_TYPES: ReadonlySet<QuestionType> = new Set(["multiple_choice", "true_false", "visual"]);

/**
 * Status changes an admin can make (same as question_transition_allowed() in
 * 0004, minus draft → ai_validated, which only the Phase 7 pipeline sets).
 */
export const TRANSITIONS: Record<QuestionStatus, QuestionStatus[]> = {
  draft: ["pending_review", "archived"],
  ai_validated: ["pending_review", "rejected", "draft"],
  pending_review: ["approved", "rejected", "draft"],
  approved: ["published", "pending_review", "archived"],
  published: ["approved", "archived"],
  rejected: ["draft", "archived"],
  archived: ["draft"],
};

/** Button wording for a move to `to`, given the current status. */
export function transitionLabel(from: QuestionStatus, to: QuestionStatus): string {
  switch (to) {
    case "pending_review":
      return from === "approved" ? "Send back to review" : "Submit for review";
    case "approved":
      return from === "published" ? "Unpublish" : "Approve";
    case "published":
      return "Publish";
    case "rejected":
      return "Reject";
    case "archived":
      return "Archive";
    case "draft":
      return from === "archived" || from === "rejected" ? "Restore to draft" : "Return to draft";
    default:
      return STATUS_LABEL[to];
  }
}

/** Readable text for the problem codes returned by question_problems() in 0004. */
export const PROBLEM_LABEL: Record<string, string> = {
  explanation_missing: "add an explanation",
  options_count: "give 2–6 options",
  one_correct_option: "mark exactly one option as correct",
  diagram_missing: "add a diagram",
  true_false_options: "use the options True and False, with one marked correct",
  unexpected_options: "remove the options (this type uses typed answers)",
  answer_missing: "add the correct answer",
  answer_not_numeric: "use a number for the answer",
};

/** Fewer published questions than this marks a topic as low coverage. */
export const LOW_COVERAGE_THRESHOLD = 20;

export type QuestionOption = { body: string; isCorrect: boolean };

/** What the editor sends to save_question(). */
export type QuestionDraft = {
  id?: string;
  topicId: string;
  subtopicId: string | null;
  type: QuestionType;
  difficulty: Difficulty;
  stem: string;
  diagramSvg: string | null;
  acceptedAnswers: string[];
  explanation: string;
  marks: number;
  estimatedSeconds: number;
  learningObjective: string | null;
  yearGroup: number | null;
  options: QuestionOption[];
  tags: string[];
};

export type QuestionSummary = {
  id: string;
  stem: string;
  type: QuestionType;
  difficulty: Difficulty;
  status: QuestionStatus;
  source: QuestionSource;
  marks: number;
  subjectName: string;
  subjectThemeKey: string;
  topicName: string;
  updatedAt: string;
};

export type QuestionReview = {
  id: string;
  action: string;
  fromStatus: QuestionStatus | null;
  toStatus: QuestionStatus;
  note: string | null;
  reviewerName: string | null;
  createdAt: string;
};

export type QuestionDetail = QuestionDraft & {
  id: string;
  status: QuestionStatus;
  source: QuestionSource;
  subjectId: string;
  subjectName: string;
  subjectThemeKey: string;
  topicName: string;
  subtopicName: string | null;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  generationJobId: string | null;
  validation: QuestionValidation | null;
  reviews: QuestionReview[];
};

export type InventoryRow = {
  subjectId: string;
  subjectName: string;
  topicId: string;
  topicName: string;
  isActive: boolean;
  published: number;
  publishedByDifficulty: Record<Difficulty, number>;
  approved: number;
  inReview: number;
  rejected: number;
};

/** Subjects → topics → subtopics, for pickers and filters. */
export type Taxonomy = {
  id: string;
  name: string;
  topics: { id: string; name: string; subtopics: { id: string; name: string }[] }[];
}[];

/** Automated check results stored on a question (questions.validation). */
export type QuestionValidation = {
  checkedAt: string;
  /** Reasons the question was saved as a draft instead of "AI validated". */
  flags: { code: string; message: string }[];
  /** Worth a look, but not failures. */
  warnings: { code: string; message: string }[];
  crossCheck: { answer: string; agrees: boolean; confidence: string; ambiguous: boolean; issue: string } | null;
  similar: { id: string; stem: string; similarity: number }[];
};
