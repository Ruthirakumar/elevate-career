import { z } from "zod";

const blankToNull = (v: unknown) => (v === "" || v === undefined ? null : v);
/** Blank inputs are "missing", not 0. */
const num = () =>
  z.preprocess((v) => (typeof v === "string" && v.trim() === "" ? undefined : v), z.coerce.number({ error: "Enter a number." }));
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date.");

export const studyTaskSchema = z
  .object({
    studentId: z.uuid(),
    activity: z.enum(["practice", "lesson", "mock", "revision"], { error: "Choose an activity." }),
    topicId: z.preprocess(blankToNull, z.uuid().nullable()),
    lessonId: z.preprocess(blankToNull, z.uuid().nullable()),
    mockExamId: z.preprocess(blankToNull, z.uuid().nullable()),
    title: z.string().trim().max(120, "Keep the title under 120 characters."),
    notes: z.preprocess(blankToNull, z.string().trim().max(500, "Keep notes under 500 characters.").nullable()),
    dueDate: isoDate,
    targetQuestions: z.preprocess(
      blankToNull,
      z.coerce.number({ error: "Enter a number." }).int("Use a whole number.").min(1, "At least 1.").max(200, "At most 200.").nullable(),
    ),
  })
  .superRefine((v, ctx) => {
    if (v.activity === "practice" && !v.topicId) ctx.addIssue({ code: "custom", path: ["topicId"], message: "Choose a topic to practise." });
    if (v.activity === "lesson" && !v.lessonId) ctx.addIssue({ code: "custom", path: ["lessonId"], message: "Choose a lesson." });
    if (v.activity === "mock" && !v.mockExamId) ctx.addIssue({ code: "custom", path: ["mockExamId"], message: "Choose a mock exam." });
    if (v.activity === "revision" && !v.title) ctx.addIssue({ code: "custom", path: ["title"], message: "Describe the revision task." });
  });

export type StudyTaskInput = z.infer<typeof studyTaskSchema>;

export const weekParam = isoDate;

export const learningSettingsSchema = z
  .object({
    weakThreshold: num().pipe(z.number().int("Use a whole number.").min(1, "1–100.").max(100, "1–100.")),
    weakMinAnswers: num().pipe(z.number().int("Use a whole number.").min(1, "At least 1.").max(200, "At most 200.")),
    masteryThreshold: num().pipe(z.number().int("Use a whole number.").min(1, "1–100.").max(100, "1–100.")),
    masteryMinAnswers: num().pipe(z.number().int("Use a whole number.").min(1, "At least 1.").max(500, "At most 500.")),
    dailyTarget: num().pipe(z.number().int("Use a whole number.").min(1, "At least 1.").max(20, "At most 20.")),
  })
  .refine((v) => v.masteryThreshold >= v.weakThreshold, { path: ["masteryThreshold"], message: "Must be at least the weak-topic bar." });
