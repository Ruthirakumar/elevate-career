import "server-only";
import { createHmac } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env.server";

/**
 * App-level rate limits backed by `public.rate_limit()` (migration 0009).
 *
 * Keys are HMAC-SHA-256 hashes, so the database never holds an email,
 * username or IP address. If the migration isn't applied yet the limiter
 * "fails open" (allows the attempt) and logs once, so sign-in keeps working.
 */

export type Rule = { key: string; max: number; windowSeconds: number };

export const LIMITS = {
  /** Failed log-ins per account. */
  loginAccount: { max: 10, windowSeconds: 15 * 60 },
  /** Failed log-ins per visitor (IP), across accounts. */
  loginIp: { max: 50, windowSeconds: 15 * 60 },
  /** Parent sign-ups per visitor (IP). */
  signupIp: { max: 5, windowSeconds: 60 * 60 },
  /** Child accounts created per parent per day. */
  childCreate: { max: 20, windowSeconds: 24 * 60 * 60 },
} as const;

export function limitKey(kind: string, value: string): string {
  const digest = createHmac("sha256", serverEnv.supabaseServiceRoleKey()).update(`${kind}\u0000${value.toLowerCase()}`).digest("hex");
  return `${kind}:${digest.slice(0, 40)}`;
}

/** The visitor's IP as reported by the hosting proxy (Vercel sets x-forwarded-for). */
export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "unknown";
}

let warned = false;

/** True if every rule still allows an attempt. With `consume`, records one attempt against each. */
export async function checkLimits(rules: Rule[], consume: boolean): Promise<boolean> {
  const db = createAdminClient();
  for (const r of rules) {
    const { data, error } = await db.rpc("rate_limit", { p_key: r.key, p_max: r.max, p_window_seconds: r.windowSeconds, p_consume: consume });
    if (error) {
      if (!warned) {
        console.warn("[rate-limit] unavailable, allowing attempts (is migration 0009 applied?):", error.code);
        warned = true;
      }
      return true;
    }
    if (data === false) return false;
  }
  return true;
}

export async function resetLimit(key: string): Promise<void> {
  await createAdminClient().rpc("rate_limit_reset", { p_key: key });
}
