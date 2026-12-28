import { z } from "zod";
import { DIFFICULTIES } from "@/services/questions/types";

const blankToNull = (v: unknown) => (v === "" || v === undefined ? null : v);

export const startPracticeSchema = z.object({
  topicId: z.uuid("Choose a topic."),
  subtopicId: z.preprocess(blankToNull, z.uuid().nullable()),
  difficulty: z.preprocess(blankToNull, z.enum(DIFFICULTIES).nullable()),
  count: z.coerce.number().int().min(1).max(30),
  timeLimitSeconds: z.preprocess(blankToNull, z.coerce.number().int().min(60).max(7200).nullable()),
});

export const submitAnswerSchema = z.object({
  attemptId: z.uuid(),
  questionId: z.uuid(),
  optionId: z.uuid().nullable(),
  text: z.string().max(200, "Keep your answer under 200 characters.").nullable(),
  seconds: z.number().int().min(0).max(7200).nullable(),
});
