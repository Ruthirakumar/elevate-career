import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { estimateCost } from "./job-types";
import type { AiUsage } from "./provider";

export { estimateCost };

/**
 * AI settings, cost and the monthly budget (spec §6 "AI cost optimisation").
 * Prices live in the database (ai_settings) so they can follow the official
 * pricing page without a code change. Usage is written with the secret key:
 * admins can read the log but nobody can edit it.
 */

export type AiSettings = {
  generationEnabled: boolean;
  monthlyBudgetUsd: number;
  maxItemsPerJob: number;
  crossCheckEnabled: boolean;
  model: string;
  prices: { input: number; output: number; cacheRead: number; cacheWrite: number };
  pricesCheckedOn: string;
};

export type AiPurpose = "question_generation" | "question_cross_check" | "question_regeneration" | "lesson_generation";

export async function getAiSettings(): Promise<AiSettings> {
  const { data, error } = await createAdminClient().from("ai_settings").select("*").single();
  if (error || !data) throw new Error(`Couldn't load AI settings: ${error?.message ?? "missing row"}`);
  return {
    generationEnabled: data.generation_enabled,
    monthlyBudgetUsd: Number(data.monthly_budget_usd),
    maxItemsPerJob: data.max_items_per_job,
    crossCheckEnabled: data.cross_check_enabled,
    model: data.model,
    prices: {
      input: Number(data.input_usd_per_mtok),
      output: Number(data.output_usd_per_mtok),
      cacheRead: Number(data.cache_read_usd_per_mtok),
      cacheWrite: Number(data.cache_write_usd_per_mtok),
    },
    pricesCheckedOn: data.prices_checked_on,
  };
}

export function costOf(usage: Pick<AiUsage, "inputTokens" | "outputTokens" | "cacheReadTokens" | "cacheWriteTokens">, prices: AiSettings["prices"]): number {
  return (
    (usage.inputTokens * prices.input +
      usage.outputTokens * prices.output +
      usage.cacheReadTokens * prices.cacheRead +
      usage.cacheWriteTokens * prices.cacheWrite) /
    1_000_000
  );
}

export async function spendThisMonth(): Promise<number> {
  const { data, error } = await createAdminClient().rpc("ai_spend_this_month");
  if (error) throw new Error(`Couldn't read AI spend: ${error.message}`);
  return Number(data ?? 0);
}

/** Refuses work that would take this month's spend past the budget. */
export async function checkBudget(settings: AiSettings, nextCostUsd: number): Promise<{ ok: true } | { ok: false; message: string }> {
  if (!settings.generationEnabled) {
    return { ok: false, message: "AI generation is switched off in AI settings." };
  }
  const spent = await spendThisMonth();
  if (spent + nextCostUsd > settings.monthlyBudgetUsd) {
    return {
      ok: false,
      message: `This month's AI budget of $${settings.monthlyBudgetUsd.toFixed(2)} would be exceeded ($${spent.toFixed(2)} spent so far). Raise it in AI settings to continue.`,
    };
  }
  return { ok: true };
}

/** Records one call. Failed calls are recorded too: they are billed. Returns the cost. */
export async function logUsage(entry: {
  settings: AiSettings;
  purpose: AiPurpose;
  usage: AiUsage | null;
  ok: boolean;
  error?: string | null;
  jobId?: string | null;
  actorId: string;
  itemsRequested?: number;
  itemsReturned?: number;
}): Promise<number> {
  const cost = entry.usage ? costOf(entry.usage, entry.settings.prices) : 0;
  const { error } = await createAdminClient()
    .from("ai_usage_logs")
    .insert({
      job_id: entry.jobId ?? null,
      actor_id: entry.actorId,
      purpose: entry.purpose,
      model: entry.usage?.model ?? entry.settings.model,
      input_tokens: entry.usage?.inputTokens ?? 0,
      output_tokens: entry.usage?.outputTokens ?? 0,
      cache_read_tokens: entry.usage?.cacheReadTokens ?? 0,
      cache_write_tokens: entry.usage?.cacheWriteTokens ?? 0,
      cost_usd: Number(cost.toFixed(6)),
      ok: entry.ok,
      stop_reason: entry.usage?.stopReason ?? null,
      error: entry.error ? entry.error.slice(0, 500) : null,
      items_requested: entry.itemsRequested ?? null,
      items_returned: entry.itemsReturned ?? null,
      duration_ms: entry.usage?.durationMs ?? null,
    });
  if (error) console.error("[ai] couldn't log usage", entry.purpose, error.message);
  return cost;
}
