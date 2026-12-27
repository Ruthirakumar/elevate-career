import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Landing point for links in Supabase emails (sign-up confirmation).
 * Exchanges the one-time code for a session, then sends the parent to their area.
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL("/parent", origin));
    console.error("[auth/callback]", error.code, error.message);
  }

  return NextResponse.redirect(new URL("/login?error=link", origin));
}
