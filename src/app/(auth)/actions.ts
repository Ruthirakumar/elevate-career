"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { checkLimits, clientIp, LIMITS, limitKey, resetLimit } from "@/lib/rate-limit";
import { childEmail, homeForRole } from "@/lib/auth/roles";
import {
  childLogInSchema,
  fieldErrorsOf,
  parentLogInSchema,
  parentSignUpSchema,
  type FormState,
} from "@/lib/validations/auth";

const GENERIC_LOGIN_ERROR = "That doesn't match our records. Check the details and try again.";

/**
 * Where email links point. Uses SITE_URL when set (recommended in production),
 * so links never depend on request headers. Supabase also only redirects to
 * URLs on its allow list.
 */
async function siteOrigin() {
  const configured = process.env.SITE_URL?.replace(/\/+$/, "");
  if (configured) return configured;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function signUpParent(_prev: FormState, formData: FormData): Promise<FormState> {
  const raw = Object.fromEntries(formData) as Record<string, string>;
  const parsed = parentSignUpSchema.safeParse(raw);
  if (!parsed.success) {
    return { fieldErrors: fieldErrorsOf(parsed.error), values: { displayName: raw.displayName, email: raw.email } };
  }

  const { displayName, email, password } = parsed.data;
  const ip = await clientIp();
  if (!(await checkLimits([{ key: limitKey("signup:ip", ip), ...LIMITS.signupIp }], true))) {
    return { message: "Too many sign-ups from this connection. Please try again in an hour.", values: { displayName, email } };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName },
      emailRedirectTo: `${await siteOrigin()}/auth/callback`,
    },
  });

  if (error) {
    const message =
      error.code === "weak_password"
        ? "Choose a stronger password: mix letters, numbers and symbols."
        : error.code === "over_email_send_rate_limit" || error.status === 429
          ? "Too many attempts. Please wait a few minutes and try again."
          : error.code === "email_address_not_authorized"
            ? "We couldn't send a confirmation email to this address yet. Please try again later."
          : error.code === "user_already_exists" || error.code === "email_exists"
            ? "An account with this email already exists. Try logging in."
            : "We couldn't create your account. Please try again.";
    if (!["weak_password", "user_already_exists", "email_exists"].includes(error.code ?? "")) {
      console.error("[signup]", error.code, error.message);
    }
    return { message, values: { displayName, email } };
  }

  // Email confirmation off: signed in straight away.
  if (data.session) redirect("/parent");

  // Email confirmation on: Supabase has sent a link to /auth/callback.
  return { ok: true, message: email };
}

export async function logIn(_prev: FormState, formData: FormData): Promise<FormState> {
  const mode = formData.get("mode") === "child" ? "child" : "parent";
  const raw = Object.fromEntries(formData) as Record<string, string>;

  let email: string;
  if (mode === "child") {
    const parsed = childLogInSchema.safeParse(raw);
    if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values: { username: raw.username } };
    email = childEmail(parsed.data.username);
  } else {
    const parsed = parentLogInSchema.safeParse(raw);
    if (!parsed.success) return { fieldErrors: fieldErrorsOf(parsed.error), values: { email: raw.email } };
    email = parsed.data.email;
  }

  const values: Record<string, string> = mode === "child" ? { username: raw.username } : { email: raw.email };
  // Limits per account and per visitor. Only failures count, so a family
  // sharing a connection isn't locked out by successful log-ins.
  const rules = [
    { key: limitKey("login:acct", email), ...LIMITS.loginAccount },
    { key: limitKey("login:ip", await clientIp()), ...LIMITS.loginIp },
  ];
  if (!(await checkLimits(rules, false))) {
    return { message: "Too many attempts. Please wait 15 minutes and try again.", values };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: raw.password });

  if (error || !data.user) {
    if (error?.code !== "email_not_confirmed") await checkLimits(rules, true);
    if (error?.code === "email_not_confirmed") {
      return { message: "Please confirm your email first. Check your inbox for the link we sent.", values };
    }
    if (error?.status === 429) {
      return { message: "Too many attempts. Please wait a few minutes and try again.", values };
    }
    return { message: GENERIC_LOGIN_ERROR, values };
  }

  await resetLimit(rules[0].key).catch(() => {});

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .maybeSingle();

  redirect(homeForRole(profile?.role));
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
