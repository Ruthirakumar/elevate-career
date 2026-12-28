import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { serverEnv } from "@/lib/env.server";

/**
 * The only place that talks to an AI provider. Services describe what they
 * need (system prompt, prompt, output schema); this returns validated data
 * plus the usage to bill, so the provider can be swapped (spec §2).
 *
 * AI_PROVIDER=fake (with ELEVATE_ALLOW_FAKE_AI=1) uses each request's `fake`
 * builder instead of calling Claude: for automated tests only, never in a
 * real deployment. It costs nothing but reports token usage like a real call.
 */

export type AiUsage = {
  model: string;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  stopReason: string | null;
  durationMs: number;
};

export type StructuredRequest<T> = {
  model: string;
  system: string;
  prompt: string;
  schema: z.ZodType<T>;
  maxTokens: number;
  effort: "low" | "medium" | "high";
  /** Builds a plausible answer for the fake provider (tests). */
  fake: (prompt: string) => T;
};

export type StructuredResult<T> =
  | { ok: true; data: T; usage: AiUsage }
  | { ok: false; message: string; usage: AiUsage | null };

export interface AiProvider {
  readonly name: "anthropic" | "fake";
  structured<T>(request: StructuredRequest<T>): Promise<StructuredResult<T>>;
}

function messageForError(error: unknown): string {
  if (error instanceof Anthropic.AuthenticationError) return "The Claude API key was rejected. Check ANTHROPIC_API_KEY.";
  if (error instanceof Anthropic.PermissionDeniedError) return "This Claude API key isn't allowed to use this model.";
  if (error instanceof Anthropic.RateLimitError) return "Claude is rate limited right now. Wait a minute and try again.";
  if (error instanceof Anthropic.BadRequestError) {
    return "Claude rejected the request. Check that your Claude Console account has credit; the server log has details.";
  }
  if (error instanceof Anthropic.APIConnectionError) return "Couldn't reach Claude. Check your connection and try again.";
  if (error instanceof Error && error.message.includes("ANTHROPIC_API_KEY")) return error.message;
  return "Claude couldn't complete the request. Please try again.";
}

const anthropicProvider: AiProvider = {
  name: "anthropic",
  async structured<T>(r: StructuredRequest<T>): Promise<StructuredResult<T>> {
    const started = Date.now();
    let message: Anthropic.Beta.BetaMessage;
    try {
      const client = new Anthropic({ apiKey: serverEnv.anthropicApiKey(), maxRetries: 1 });
      // Streamed so a long answer can't hit an idle HTTP timeout.
      message = await client.beta.messages
        .stream({
          model: r.model,
          max_tokens: r.maxTokens,
          // If a safety classifier wrongly declines, the API retries on the recommended model.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system: r.system,
          messages: [{ role: "user", content: r.prompt }],
          output_config: {
            effort: r.effort,
            // Schema only: parsed below, so usage is recorded even if the output is bad.
            format: { type: "json_schema", schema: betaZodOutputFormat(r.schema).schema },
          },
        })
        .finalMessage();
    } catch (error) {
      console.error("[ai] request failed", error instanceof Error ? error.message : error);
      return { ok: false, message: messageForError(error), usage: null };
    }

    const usage: AiUsage = {
      model: message.model,
      inputTokens: message.usage.input_tokens,
      outputTokens: message.usage.output_tokens,
      cacheReadTokens: message.usage.cache_read_input_tokens ?? 0,
      cacheWriteTokens: message.usage.cache_creation_input_tokens ?? 0,
      stopReason: message.stop_reason,
      durationMs: Date.now() - started,
    };
    switch (message.stop_reason) {
      case "end_turn":
        break;
      case "refusal":
        return { ok: false, message: "Claude declined this request. Try different instructions.", usage };
      case "max_tokens":
        return { ok: false, message: "The answer was too long to finish. Ask for fewer items at once.", usage };
      default:
        return { ok: false, message: `Claude stopped early (${message.stop_reason}). Please try again.`, usage };
    }

    const text = message.content.findLast((b) => b.type === "text")?.text ?? "";
    try {
      const parsed = r.schema.safeParse(JSON.parse(text));
      if (parsed.success) return { ok: true, data: parsed.data, usage };
    } catch {
      // fall through
    }
    return { ok: false, message: "Claude's answer wasn't in the expected format. Please try again.", usage };
  },
};

const fakeProvider: AiProvider = {
  name: "fake",
  async structured<T>(r: StructuredRequest<T>): Promise<StructuredResult<T>> {
    const data = r.schema.parse(r.fake(r.prompt));
    const out = JSON.stringify(data);
    return {
      ok: true,
      data,
      usage: {
        model: r.model,
        inputTokens: Math.ceil((r.system.length + r.prompt.length) / 4),
        outputTokens: Math.ceil(out.length / 4) + 500,
        cacheReadTokens: 0,
        cacheWriteTokens: 0,
        stopReason: "end_turn",
        durationMs: 5,
      },
    };
  },
};

export function aiProvider(): AiProvider {
  if (process.env.AI_PROVIDER === "fake") {
    if (process.env.ELEVATE_ALLOW_FAKE_AI !== "1") {
      throw new Error("AI_PROVIDER=fake is for automated tests and also needs ELEVATE_ALLOW_FAKE_AI=1.");
    }
    return fakeProvider;
  }
  return anthropicProvider;
}
