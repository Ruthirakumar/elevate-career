import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { homeForRole, type AppRole } from "./roles";

export type CurrentUser = {
  id: string;
  role: AppRole;
  displayName: string;
};

/**
 * The signed-in user, or null. Verifies the session token (getClaims) and reads
 * the role from the database, never from anything the browser sent.
 * Memoised per request, so layouts and pages can both call it.
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // Session checks are per request (Supabase compares token expiry with the
  // clock). Wait for the real request so Cache Components never tries to
  // prerender this, which otherwise fails with "unstable value Date.now()".
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (error || !userId) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, display_name")
    .eq("id", userId)
    .maybeSingle();
  if (!profile) return null;

  return { id: profile.id, role: profile.role as AppRole, displayName: profile.display_name };
});

/**
 * Authorisation gate for layouts, pages and server actions. Redirects
 * signed-out users to /login and other roles to their own area.
 */
export async function requireRole(...allowed: AppRole[]): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (!allowed.includes(user.role)) redirect(homeForRole(user.role));
  return user;
}
