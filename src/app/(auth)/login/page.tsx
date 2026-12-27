import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";

// Phase 3 replaces this with the real Supabase sign-in form.
export const metadata: Metadata = { title: "Log in", robots: { index: false } };

export default function LoginPage() {
  return (
    <ComingSoon
      title="Log in"
      description="Accounts aren't open yet. Signing in for parents and children is being built next."
    />
  );
}
