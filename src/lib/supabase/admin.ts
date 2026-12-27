import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";

/**
 * Service-role Supabase client: BYPASSES Row Level Security.
 *
 * Only for privileged server jobs (AI generation pipeline, creating child
 * logins, analytics roll-ups). Callers MUST first verify the user's role with
 * `requireRole(...)` and should write an audit log entry.
 */
export function createAdminClient() {
  return createClient(publicEnv().NEXT_PUBLIC_SUPABASE_URL, serverEnv.supabaseServiceRoleKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
