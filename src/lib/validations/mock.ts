import { z } from "zod";

export const mockDetailsSchema = z.object({
  title: z.string().trim().min(3, "Give the mock a title of at least 3 characters.").max(120, "Keep the title under 120 characters."),
  instructions: z.string().trim().max(4000, "Keep the instructions under 4,000 characters."),
  timeLimitMinutes: z.coerce.number({ error: "Enter the time in minutes." }).int("Use whole minutes.").min(5, "At least 5 minutes.").max(180, "At most 180 minutes."),
  yearGroup: z.preprocess((v) => (v === "" ? null : v), z.coerce.number().int().min(3).max(6).nullable()),
});

export const saveMockAnswerSchema = z.object({
  attemptId: z.uuid(),
  questionId: z.uuid(),
  optionId: z.uuid().nullable(),
  text: z.string().max(200, "Keep your answer under 200 characters.").nullable(),
  flagged: z.boolean(),
});
