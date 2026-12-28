import "server-only";
import { z } from "zod";
import { aiProvider, type StructuredResult } from "./provider";

/**
 * Drafts lessons with Claude. Admin-only and never called for students: the
 * job runner saves the result as drafts, and children read published rows.
 */

export type LessonRequest = {
  model: string;
  subject: string;
  topic: string;
  topicDescription: string | null;
  subtopic: string | null;
  level: "foundation" | "intermediate" | "advanced";
  count: number;
  notes: string | null;
  existingTitles: string[];
};

export type GeneratedLesson = { title: string; summary: string; estimatedMinutes: number; bodyMd: string };

const outputSchema = z.object({
  lessons: z.array(
    z.object({
      title: z.string().describe("Specific lesson title, under 80 characters"),
      summary: z.string().describe("One sentence for the child, under 200 characters"),
      estimated_minutes: z.number().int().describe("Realistic time to read and work through, 5 to 30"),
      body_md: z.string().describe("The full lesson in Markdown"),
    }),
  ),
});

const SYSTEM = `You write lessons for Elevate, an 11+ preparation website for UK children aged 8 to 11. An adult reviews every lesson before children see it, then children read it on their own before practising questions.

Audience and language
- Write to the child as "you", in British English, with short sentences and a warm, calm tone.
- Explain any new term in plain words the first time it appears.
- Use UK contexts: pounds and pence, metric units, UK school vocabulary. Use varied first names.
- Keep content suitable for children. Do not ask for personal details and do not include links.
- Do not name or quote exam boards, schools, published papers or copyrighted texts. Write original examples and passages.

Each lesson's structure, using ## headings
1. What you'll learn: two to four bullet points.
2. The key idea, explained step by step.
3. Worked examples: at least two, building in difficulty, showing every step.
4. Watch out: common mistakes and how to avoid them.
5. Try it yourself: three to five short questions.
6. Answers: the answer to each question with a brief reason.
7. Remember: a one or two sentence recap.

Formatting
- The page shows Markdown with headings, lists, bold, tables and > for tips. It cannot show images, HTML or LaTeX, so write fractions as 3/4 and multiplication as ×.
- Do not repeat the lesson title as a heading.
- For visual topics, teach through clear verbal descriptions, tables and simple Unicode shapes such as ▲ ■ ●. Never refer to a picture that is not there.

Accuracy matters most: a child will trust what you write. Work out every example and answer again before finishing, and make sure each question has exactly one correct answer.`;

const LEVELS = {
  foundation: "Foundation: first introduction, assume no earlier knowledge of the topic.",
  intermediate: "Intermediate: the child knows the basics and is ready for typical 11+ difficulty.",
  advanced: "Advanced: stretching, multi-step work for a confident child.",
} as const;

function buildPrompt(r: LessonRequest): string {
  return [
    `Write ${r.count === 1 ? "1 lesson" : `${r.count} lessons that follow on from each other`}.`,
    `Subject: ${r.subject}`,
    `Topic: ${r.topic}`,
    r.topicDescription && `Topic description: ${r.topicDescription}`,
    r.subtopic && `Cover only this subtopic: ${r.subtopic}`,
    `Level: ${LEVELS[r.level]}`,
    r.existingTitles.length > 0 &&
      `This topic already has these lessons, so cover something different:\n${r.existingTitles.map((t) => `- ${t}`).join("\n")}`,
    r.notes && `Extra instructions from the admin: ${r.notes}`,
  ]
    .filter(Boolean)
    .join("\n\n");
}

function fakeLessons(r: LessonRequest): z.infer<typeof outputSchema> {
  return {
    lessons: Array.from({ length: r.count }, (_, i) => ({
      title: `[Fake] ${r.topic} lesson ${r.existingTitles.length + i + 1}`,
      summary: `A practice lesson about ${r.topic}.`,
      estimated_minutes: 10,
      body_md: `## What you'll learn\n\n- One idea about ${r.topic}\n- Another idea\n\n## The key idea\n\n${"This is placeholder text written by the test provider. ".repeat(6)}\n\n## Remember\n\nPractise a little every day.`,
    })),
  };
}

export async function generateLessons(request: LessonRequest): Promise<StructuredResult<GeneratedLesson[]>> {
  const result = await aiProvider().structured({
    model: request.model,
    system: SYSTEM,
    prompt: buildPrompt(request),
    schema: outputSchema,
    maxTokens: 64000,
    effort: "medium",
    fake: () => fakeLessons(request),
  });
  if (!result.ok) return result;

  const lessons = result.data.lessons.slice(0, request.count).map((l) => ({
    title: l.title.trim().slice(0, 120),
    summary: l.summary.trim().slice(0, 300),
    estimatedMinutes: Math.min(120, Math.max(1, l.estimated_minutes)),
    bodyMd: l.body_md.trim(),
  }));
  const usable = lessons.length > 0 && lessons.every((l) => l.title && l.bodyMd.length >= 200 && l.bodyMd.length <= 50000);
  return usable ? { ok: true, data: lessons, usage: result.usage } : { ok: false, message: "Claude's lesson wasn't usable. Please try again.", usage: result.usage };
}
