import { z } from "zod";
import { DIFFICULTIES, QUESTION_STATUSES, QUESTION_TYPES } from "@/services/questions/types";

/** Input from the question editor. Shape rules only; checkQuestion() covers readiness. */
export const questionDraftSchema = z
  .object({
    id: z.uuid().optional(),
    topicId: z.uuid({ message: "Choose a topic." }),
    subtopicId: z.uuid().nullable(),
    type: z.enum(QUESTION_TYPES),
    difficulty: z.enum(DIFFICULTIES),
    stem: z.string().trim().min(5, "Write the question (at least 5 characters).").max(2000, "Keep the question under 2,000 characters."),
    diagramSvg: z
      .string()
      .trim()
      .max(20000, "The diagram is too large (20 KB max).")
      .nullable()
      .transform((v) => (v ? v : null))
      .refine((v) => v === null || /^<svg[\s>]/i.test(v), "Paste SVG markup that starts with <svg>."),
    acceptedAnswers: z.array(z.string().trim().max(200, "Answers are at most 200 characters.")).max(10, "Up to 10 accepted answers."),
    explanation: z.string().trim().max(4000, "Keep the explanation under 4,000 characters."),
    marks: z.number().int().min(1, "Marks are 1–10.").max(10, "Marks are 1–10."),
    estimatedSeconds: z.number().int().min(10, "Time is 10–900 seconds.").max(900, "Time is 10–900 seconds."),
    learningObjective: z
      .string()
      .trim()
      .max(200, "Keep the learning objective under 200 characters.")
      .nullable()
      .transform((v) => (v ? v : null)),
    yearGroup: z.number().int().min(3).max(6).nullable(),
    options: z
      .array(z.object({ body: z.string().trim().min(1, "Options can't be blank.").max(300, "Options are at most 300 characters."), isCorrect: z.boolean() }))
      .max(6, "Up to 6 options."),
    tags: z
      .array(
        z
          .string()
          .trim()
          .toLowerCase()
          .max(40, "Tags are at most 40 characters.")
          .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Tags use lowercase letters, numbers and hyphens, like word-problems."),
      )
      .max(10, "Up to 10 tags."),
  })
  .superRefine((q, ctx) => {
    const seen = new Set<string>();
    for (const o of q.options) {
      const key = o.body.trim().replace(/\s+/g, " ").toLowerCase();
      if (seen.has(key)) {
        ctx.addIssue({ code: "custom", path: ["options"], message: `"${o.body.trim()}" appears more than once.` });
        return;
      }
      seen.add(key);
    }
  });

export type QuestionDraftInput = z.input<typeof questionDraftSchema>;

export const questionFiltersSchema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  subject: z.uuid().optional().catch(undefined),
  topic: z.uuid().optional().catch(undefined),
  difficulty: z.enum(DIFFICULTIES).optional().catch(undefined),
  type: z.enum(QUESTION_TYPES).optional().catch(undefined),
  status: z.enum(QUESTION_STATUSES).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(10000).optional().catch(undefined),
});
export type QuestionFilters = z.infer<typeof questionFiltersSchema>;

export const statusChangeSchema = z.object({
  to: z.enum(QUESTION_STATUSES),
  note: z.string().trim().max(500, "Keep the note under 500 characters.").optional(),
});
