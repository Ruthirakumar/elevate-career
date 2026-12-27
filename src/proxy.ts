import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { homeForRole } from "@/lib/auth/roles";

/**
 * Runs before every page request:
 *  1. Refreshes the Supabase session cookie when the access token is near expiry.
 *  2. Coarse routing: signed-out users can't open app areas; signed-in users skip
 *     /login and /signup; each role is sent to its own area.
 * The authoritative check is requireRole() in each area's layout (role read from
 * the database). This only saves a round trip.
 */
const AREAS = [
  { prefix: "/student", role: "student" },
  { prefix: "/parent", role: "parent" },
  { prefix: "/admin", role: "admin" },
] as const;

const AUTH_PAGES = ["/login", "/signup"];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // Verifies the JWT and refreshes the session if needed. Do not remove.
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;

  const path = request.nextUrl.pathname;
  const area = AREAS.find((a) => path === a.prefix || path.startsWith(`${a.prefix}/`));

  const redirectTo = (pathname: string) => {
    const url = request.nextUrl.clone();
    url.pathname = pathname;
    url.search = "";
    const redirect = NextResponse.redirect(url);
    // Keep any refreshed session cookies.
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  };

  if (!claims) {
    return area ? redirectTo("/login") : response;
  }

  const role = (claims.app_metadata as { role?: string } | undefined)?.role ?? "parent";
  if (AUTH_PAGES.includes(path)) return redirectTo(homeForRole(role));
  if (area && area.role !== role) return redirectTo(homeForRole(role));

  return response;
}

export const config = {
  // Only routes that depend on the session. Public pages stay untouched (and static).
  matcher: [
    "/student/:path*",
    "/parent/:path*",
    "/admin/:path*",
    "/login",
    "/signup",
  ],
};
