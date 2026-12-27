import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { serverEnv } from "@/lib/env.server";

/**
 * Drafts lessons with Claude. Admin-only and never called for students: the
 * caller saves the result as drafts, and children read the published rows.
 */

const MODEL = "claude-opus-5-6";

export type LessonRequest = {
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

/** What the call used. Present even when the output was unusable, because it is still billed. */
export type AiUsage = {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  stopReason: string | null;
};

export type LessonResult =
  | { ok: true; lessons: GeneratedLesson[]; usage: AiUsage }
  | { ok: false; message: string; usage: AiUsage | null };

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

export async function generateLessons(request: LessonRequest): Promise<LessonResult> {
  const client = new Anthropic({ apiKey: serverEnv.anthropicApiKey(), maxRetries: 1 });

  let message: Anthropic.Beta.BetaMessage;
  try {
    // Streamed so a long answer can't hit an idle HTTP timeout.
    message = await client.beta.messages
      .stream({
        model: MODEL,
        max_tokens: 64000,
        // If a safety classifier wrongly declines, retry on the recommended model.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system: SYSTEM,
        messages: [{ role: "user", content: buildPrompt(request) }],
        output_config: {
          effort: "medium",
          // Schema only: parsed below, so usage is recorded even if the output is bad.
          format: { type: "json_schema", schema: betaZodOutputFormat(outputSchema).schema },
        },
      })
      .finalMessage();
  } catch (error) {
    console.error("[ai] lesson generation failed", error instanceof Error ? error.message : error);
    return { ok: false, message: messageForError(error), usage: null };
  }

  const usage: AiUsage = {
    model: message.model,
    inputTokens: message.usage.input_tokens,
    outputTokens: message.usage.output_tokens,
    cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
    cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0,
    stopReason: message.stop_reason,
  };

  if (message.stop_reason === "refusal") {
    return { ok: false, message: "Claude declined this request. Try rewording your instructions.", usage };
  }
  if (message.stop_reason === "max_tokens") {
    return { ok: false, message: "The lessons were too long to finish. Ask for fewer at once.", usage };
  }
  const lessons = message.stop_reason === "end_turn" ? parseLessons(message) : null;
  if (!lessons) return { ok: false, message: "Claude's answer wasn't usable. Please try again.", usage };
  return { ok: true, lessons: lessons.slice(0, request.count), usage };
}

/** Lessons that fit the database limits, or null if any is unusable. */
function parseLessons(message: Anthropic.Beta.BetaMessage): GeneratedLesson[] | null {
  const text = message.content.findLast((b) => b.type === "text")?.text;
  let json: unknown;
  try {
    json = JSON.parse(text ?? "");
  } catch {
    return null;
  }
  const parsed = outputSchema.safeParse(json);
  if (!parsed.success || parsed.data.lessons.length === 0) return null;

  const lessons = parsed.data.lessons.map((l) => ({
    title: l.title.trim().slice(0, 120),
    summary: l.summary.trim().slice(0, 300),
    estimatedMinutes: Math.min(120, Math.max(1, l.estimated_minutes)),
    bodyMd: l.body_md.trim(),
  }));
  return lessons.every((l) => l.title && l.bodyMd.length >= 200 && l.bodyMd.length <= 50000) ? lessons : null;
}

function messageForError(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) return "The Claude API key was rejected. Check ANTHROPIC_API_KEY.";
  if (error instanceof Anthropic.PermissionDeniedError) return "This Claude API key isn't allowed to use this model.";
  if (error instanceof Anthropic.RateLimitError) return "Claude is rate limited right now. Wait a minute and try again.";
  if (error instanceof Anthropic.BadRequestError) {
    return "Claude rejected the request. Check that your Claude Console account has credit; the server log has details.";
  }
  if (error instanceof Anthropic.APIConnectionError) return "Couldn't reach Claude. Check your connection and try again.";
  return "Claude couldn't generate the lessons. Please try again.";
}
