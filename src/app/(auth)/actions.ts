"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { childEmail, homeForRole } from "@/lib/auth/roles";
import {
  childLogInSchema,
  fieldErrorsOf,
  parentLogInSchema,
  parentSignUpSchema,
  type FormState,
} from "@/lib/validations/auth";

const GENERIC_LOGIN_ERROR = "That doesn't match our records. Check the details and try again.";

async function siteOrigin() {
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

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password: raw.password });

  if (error || !data.user) {
    const values: Record<string, string> =
      mode === "child" ? { username: raw.username } : { email: raw.email };
    if (error?.code === "email_not_confirmed") {
      return { message: "Please confirm your email first. Check your inbox for the link we sent.", values };
    }
    if (error?.status === 429) {
      return { message: "Too many attempts. Please wait a few minutes and try again.", values };
    }
    return { message: GENERIC_LOGIN_ERROR, values };
  }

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
