import { z } from "zod";
import { DIFFICULTIES, QUESTION_TYPES } from "@/services/questions/types";

const optionalId = z
  .string()
  .optional()
  .transform((v) => v || undefined)
  .pipe(z.uuid().optional());
const notes = z
  .string()
  .trim()
  .max(1000, "Keep instructions under 1,000 characters.")
  .optional()
  .transform((v) => v || null);

/** Question generation request (spec §5A: subject, topic, subtopic, difficulty, type, count, marks, age, explanations). */
export const questionJobSchema = z.object({
  topicId: z.uuid({ message: "Choose a topic." }),
  subtopicId: optionalId,
  type: z.enum(QUESTION_TYPES),
  difficulty: z.enum(DIFFICULTIES),
  count: z.coerce.number().int("Use a whole number.").min(1, "Ask for at least 1 question.").max(500, "Ask for at most 500 questions."),
  marks: z.coerce.number().int().min(1, "Marks are 1–10.").max(10, "Marks are 1–10."),
  yearGroup: z
    .string()
    .optional()
    .transform((v) => (v ? Number(v) : null))
    .pipe(z.number().int().min(3).max(6).nullable()),
  explanation: z.enum(["brief", "detailed"]),
  notes,
});
export type QuestionJobInput = z.infer<typeof questionJobSchema>;

export const lessonJobSchema = z.object({
  topicId: z.uuid(),
  subtopicId: optionalId,
  level: z.enum(["foundation", "intermediate", "advanced"]),
  count: z.coerce.number().int().min(1).max(3),
  notes,
});
export type LessonJobInput = z.infer<typeof lessonJobSchema>;

export const aiSettingsSchema = z.object({
  generationEnabled: z.literal("on").optional().transform(Boolean),
  crossCheckEnabled: z.literal("on").optional().transform(Boolean),
  monthlyBudgetUsd: z.coerce.number().min(0, "The budget can't be negative.").max(100000, "That budget is too large."),
  maxItemsPerJob: z.coerce.number().int("Use a whole number.").min(1, "At least 1.").max(500, "At most 500."),
  model: z
    .string()
    .trim()
    .regex(/^[a-z0-9.-]{3,60}$/, "Use a model ID such as claude-opus-5-6."),
  inputUsdPerMtok: z.coerce.number().min(0).max(1000),
  outputUsdPerMtok: z.coerce.number().min(0).max(1000),
  cacheReadUsdPerMtok: z.coerce.number().min(0).max(1000),
  cacheWriteUsdPerMtok: z.coerce.number().min(0).max(1000),
  pricesCheckedOn: z.iso.date("Use a date like 2026-12-27."),
});
