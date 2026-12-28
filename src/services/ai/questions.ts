import "server-only";
import { z } from "zod";
import { OPTION_TYPES, TYPE_LABEL, type Difficulty, type QuestionDraft, type QuestionType } from "@/services/questions/types";
import { aiProvider, type StructuredResult } from "./provider";

/**
 * QuestionGenerationService + QuestionValidationService (spec §5A–B, §6).
 *
 * generateQuestions: Claude writes a batch of questions as structured JSON.
 * crossCheckQuestions: a separate call answers the same questions WITHOUT the
 * answer key, so a wrong key or an ambiguous question is caught instead of
 * trusting the generator. Neither is ever called on a student path.
 */

export const QUESTIONS_PER_BATCH = 10;

export type QuestionSpec = {
  model: string;
  subject: string;
  topic: string;
  topicDescription: string | null;
  subtopic: string | null;
  type: QuestionType;
  difficulty: Difficulty;
  count: number;
  marks: number;
  yearGroup: number | null;
  explanation: "brief" | "detailed";
  notes: string | null;
  /** Existing question wording in this topic, so Claude writes something new. */
  avoid: string[];
};

const generatedSchema = z.object({
  questions: z.array(
    z.object({
      stem: z.string().describe("The question, in Markdown. Self-contained; no images."),
      options: z
        .array(z.object({ text: z.string(), is_correct: z.boolean() }))
        .describe("Answer options for option-based types; empty for typed answers"),
      accepted_answers: z.array(z.string()).describe("Every acceptable typed answer, canonical first; empty for option-based types"),
      explanation: z.string().describe("Step-by-step explanation that states the correct answer"),
      estimated_seconds: z.number().int().describe("Realistic time for a well-prepared child, 15 to 300"),
      learning_objective: z.string().describe("What the question assesses, under 150 characters"),
      tags: z.array(z.string()).describe("Two or three lowercase-hyphenated tags"),
      diagram_svg: z.string().describe("Visual questions only: a complete <svg> drawing. Empty string otherwise."),
    }),
  ),
});
export type GeneratedQuestion = z.infer<typeof generatedSchema>["questions"][number];

const SYSTEM = `You write practice questions for Elevate, an 11+ preparation website for UK children aged 8 to 11. Every question is checked by software and by an adult reviewer before a child sees it, and it is then answered by many different children, so it must be correct, unambiguous and fair.

Writing for children
- British English, UK contexts (pounds and pence, metric units), varied first names, short clear sentences.
- Suitable for children: no violence, scary or adult themes, brands, real people, or requests for personal details. No links.
- Do not name or copy exam boards, schools, published papers or copyrighted texts. Write original questions and passages.

Every question
- Has exactly one correct answer that a careful child could reach with the knowledge for the level.
- Is self-contained: everything needed is in the question (and diagram, for visual questions). The page cannot show images, HTML or LaTeX; write fractions as 3/4 and multiplication as ×.
- If it contains NOT or EXCEPT, write that word in capitals.
- Has an explanation that works through the answer step by step and states the correct answer explicitly (the exact option text, or the exact number or word).

Multiple choice and visual: 4 options unless told otherwise, exactly one with is_correct true; wrong options should be plausible mistakes, similar in length to the right one, never "all/none of the above". Leave accepted_answers empty.
True or false: exactly two options, "True" and "False". Leave accepted_answers empty.
Numerical: options empty; accepted_answers holds the number only (digits, optional minus sign and decimal point, no units or commas), e.g. "45" or "2.5"; put units in the question.
Text: options empty; accepted_answers holds every acceptable spelling of a single word or short phrase.
Sequence: options empty; the child types the missing item(s); accepted_answers holds the exact answer, e.g. "17" or "N, Q".
Visual: draw the figures in diagram_svg as a self-contained <svg> with a viewBox, at most 600 by 300, using simple shapes, black or dark grey strokes and at most three fill colours; label each option figure A, B, C, D in the drawing and use those letters as the option texts. No text other than labels, no scripts, no external references.

Work out every answer again before finishing. If a question could have two defensible answers, rewrite it.`;

const DIFFICULTY_TEXT: Record<Difficulty, string> = {
  foundation: "Foundation: core skills, one or two steps, for a child new to the topic.",
  intermediate: "Intermediate: typical 11+ difficulty, two or three steps.",
  advanced: "Advanced: the hardest 11+ style, multi-step reasoning for a confident child.",
};

function buildPrompt(s: QuestionSpec): string {
  return [
    `Write ${s.count} ${TYPE_LABEL[s.type].toLowerCase()} question${s.count === 1 ? "" : "s"}.`,
    `Subject: ${s.subject}`,
    `Topic: ${s.topic}`,
    s.topicDescription && `Topic description: ${s.topicDescription}`,
    s.subtopic && `Cover only this subtopic: ${s.subtopic}`,
    `Difficulty: ${DIFFICULTY_TEXT[s.difficulty]}`,
    s.yearGroup ? `Pupils: UK Year ${s.yearGroup} (age ${s.yearGroup + 4}–${s.yearGroup + 5}).` : "Pupils: UK Years 4–6 preparing for the 11+.",
    `Each question is worth ${s.marks} mark${s.marks === 1 ? "" : "s"}; scale the work accordingly.`,
    s.explanation === "detailed"
      ? "Explanations: detailed, every step shown, plus a tip on the common mistake."
      : "Explanations: brief, two or three sentences.",
    "Vary the contexts and question styles within the batch; no two questions should test the same thing the same way.",
    s.avoid.length > 0 && `These questions already exist in this topic. Do not repeat or closely paraphrase them:\n${s.avoid.map((a) => `- ${a.slice(0, 160)}`).join("\n")}`,
    s.notes && `Extra instructions from the admin: ${s.notes}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

/* ---------- fake answers for automated tests (AI_PROVIDER=fake) ---------- */

// Varied wording, so the duplicate check only flags what a test means it to.
const FAKE_STORIES: ((a: number, b: number) => string)[] = [
  (a, b) => `A baker makes ${a} loaves before breakfast and ${b} more after lunch. How many loaves does she make?`,
  (a, b) => `Tom owns ${a} stickers and his sister hands him ${b}. How many stickers has Tom got now?`,
  (a, b) => `A bus leaves with ${a} passengers; ${b} people climb aboard at the next stop. How many riders now?`,
  (a, b) => `Our garden grows ${a} roses beside ${b} tulips. Count every flower.`,
  (a, b) => `Priya read ${a} pages on Monday then ${b} on Tuesday. Total pages?`,
  (a, b) => `In a bag sit ${a} red counters plus ${b} blue ones. How many counters altogether?`,
  (a, b) => `The corner shop sold ${a} apples in the morning, ${b} in the evening. Apples sold?`,
  (a, b) => `A train has ${a} seats in coach A and ${b} seats in coach B. Seats in all?`,
  (a, b) => `Sam scored ${a} points, then earned a bonus worth ${b}. Final score?`,
  (a, b) => `${a} ducks swim on a pond until ${b} extra ducks land. How many ducks are swimming?`,
  (a, b) => `Mia saves £${a} in May and £${b} in June. Savings so far?`,
  (a, b) => `A library shelf holds ${a} novels and ${b} atlases. Books on the shelf?`,
  (a, b) => `Workers plant ${a} oak trees and ${b} birch trees. Trees planted?`,
  (a, b) => `A choir has ${a} sopranos joined by ${b} altos. Singers in total?`,
  (a, b) => `Leo walks ${a} metres to the gate, then ${b} metres onward to school. Distance walked?`,
  (a, b) => `During a match, ${a} goals came in the first half and ${b} in the second. Goals scored?`,
];

function fakeQuestions(spec: QuestionSpec): z.infer<typeof generatedSchema> {
  const seed = Date.now() % 100000;
  const flawed = spec.notes?.includes("fake:flaws") ?? false;
  // Skip stories already used in this topic (they arrive in spec.avoid), like a real model would.
  const shape = (t: string) => t.replace(/£?\d+/g, "#");
  const fresh = FAKE_STORIES.filter((f) => !spec.avoid.some((st) => shape(st).includes(shape(f(0, 0)).slice(0, 25))));
  const stories = fresh.length >= spec.count ? fresh : FAKE_STORIES;
  return {
    questions: Array.from({ length: spec.count }, (_, i) => {
      const a = 3 + ((seed + i * 7) % 40);
      const b = 2 + ((seed + i * 3) % 9);
      const answer = a + b;
      const story = stories[i % stories.length](a, b);
      // Question 2 of a "fake:flaws" batch is marked so the fake checker disagrees with its key.
      const stem = `[Fake] ${story}${flawed && i === 1 ? " [disagree]" : ""}`;
      const typed = !OPTION_TYPES.has(spec.type);
      const tf = spec.type === "true_false";
      return {
        stem: tf ? `[Fake] True or false? ${story} Answer: ${answer}.` : stem,
        options: typed
          ? []
          : tf
            ? [{ text: "True", is_correct: true }, { text: "False", is_correct: false }]
            : [answer, answer + 1, answer - 2, answer + 10].map((n, j) => ({ text: String(n), is_correct: j === 0 })),
        accepted_answers: typed ? [String(answer)] : [],
        // Question 1 of a "fake:flaws" batch never states its answer → warning.
        explanation: flawed && i === 0 ? "Add the two numbers together carefully." : `${a} + ${b} = ${answer}, so the answer is ${answer}.`,
        estimated_seconds: 45,
        learning_objective: `Add two numbers (${spec.topic})`,
        tags: ["addition", "fake"],
        diagram_svg: spec.type === "visual" ? '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40"><rect x="5" y="5" width="30" height="30"/></svg>' : "",
      };
    }),
  };
}

export async function generateQuestions(spec: QuestionSpec): Promise<StructuredResult<GeneratedQuestion[]>> {
  const result = await aiProvider().structured({
    model: spec.model,
    system: SYSTEM,
    prompt: buildPrompt(spec),
    schema: generatedSchema,
    maxTokens: 32000,
    effort: "medium",
    fake: () => fakeQuestions(spec),
  });
  return result.ok ? { ...result, data: result.data.questions.slice(0, spec.count) } : result;
}

/** Maps Claude's output onto the editor's shape (then validated like any admin input). */
export function toDraft(
  g: GeneratedQuestion,
  ctx: { topicId: string; subtopicId: string | null; type: QuestionType; difficulty: Difficulty; marks: number; yearGroup: number | null },
): QuestionDraft {
  const usesOptions = OPTION_TYPES.has(ctx.type);
  return {
    topicId: ctx.topicId,
    subtopicId: ctx.subtopicId,
    type: ctx.type,
    difficulty: ctx.difficulty,
    stem: g.stem.trim(),
    diagramSvg: ctx.type === "visual" ? g.diagram_svg.trim() || null : null,
    acceptedAnswers: usesOptions ? [] : g.accepted_answers.map((a) => a.trim()).filter(Boolean).slice(0, 10),
    explanation: g.explanation.trim(),
    marks: ctx.marks,
    estimatedSeconds: Math.min(900, Math.max(10, Math.round(g.estimated_seconds))),
    learningObjective: g.learning_objective.trim().slice(0, 200) || null,
    yearGroup: ctx.yearGroup,
    options: usesOptions ? g.options.slice(0, 6).map((o) => ({ body: o.text.trim(), isCorrect: o.is_correct })) : [],
    tags: g.tags
      .map((t) => t.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""))
      .filter((t) => t && t.length <= 40)
      .slice(0, 5),
  };
}

/* ---------------------- independent answer check ---------------------- */

const crossCheckSchema = z.object({
  answers: z.array(
    z.object({
      number: z.number().int().describe("The question number as given"),
      answer: z.string().describe("Option letter (A, B, …) for option questions; otherwise the exact answer"),
      confidence: z.enum(["high", "medium", "low"]),
      ambiguous: z.boolean().describe("True if more than one answer is defensible or the wording is unclear"),
      issue: z.string().describe("Short note on any problem (wording, accuracy, suitability for children); empty if none"),
    }),
  ),
});
export type CrossCheck = z.infer<typeof crossCheckSchema>["answers"][number];

const CHECK_SYSTEM = `You are checking 11+ practice questions for UK children before they are published. Solve each question yourself, independently and carefully: you are not given the intended answers. Then report:
- answer: for questions with lettered options, the letter only; for typed answers, exactly what a child should type (numbers as digits only).
- ambiguous: true if a careful child could defend a different answer, or the wording is unclear.
- issue: a short note on anything a reviewer should fix (a factual error, unclear wording, unsuitable content); empty if none.
Do not guess silently: if you are unsure, say so with low confidence.`;

const LETTERS = "ABCDEF";

export function crossCheckPrompt(questions: QuestionDraft[]): string {
  return questions
    .map((q, i) => {
      const lines = [`Question ${i + 1} (${TYPE_LABEL[q.type]}):`, q.stem];
      if (q.diagramSvg) lines.push(`Diagram (SVG source):\n${q.diagramSvg}`);
      if (OPTION_TYPES.has(q.type)) q.options.forEach((o, j) => lines.push(`${LETTERS[j]}. ${o.body}`));
      return lines.join("\n");
    })
    .join("\n\n");
}

export async function crossCheckQuestions(model: string, questions: QuestionDraft[]): Promise<StructuredResult<CrossCheck[]>> {
  return aiProvider().structured({
    model,
    system: CHECK_SYSTEM,
    prompt: crossCheckPrompt(questions),
    schema: crossCheckSchema,
    maxTokens: 16000,
    effort: "medium",
    fake: () => ({
      answers: questions.map((q, i) => {
        const correct = q.options.findIndex((o) => o.isCorrect);
        // A "[disagree]" marker in the stem makes the fake checker pick a different answer.
        const disagree = q.stem.includes("[disagree]");
        return {
          number: i + 1,
          answer: OPTION_TYPES.has(q.type) ? LETTERS[disagree ? (correct + 1) % q.options.length : correct] : disagree ? "0" : q.acceptedAnswers[0] ?? "",
          confidence: "high" as const,
          ambiguous: false,
          issue: "",
        };
      }),
    }),
  }).then((r) => (r.ok ? { ...r, data: r.data.answers } : r));
}
