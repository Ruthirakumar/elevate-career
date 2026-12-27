import type { Metadata } from "next";
import { ComingSoon } from "@/components/layout/coming-soon";

// Phase 3 replaces this with parent sign-up and child onboarding.
export const metadata: Metadata = { title: "Create a parent account", robots: { index: false } };

export default function SignupPage() {
  return (
    <ComingSoon
      title="Create a parent account"
      description="Sign-up isn't open yet. Parent accounts, with logins for each child, are being built next."
    />
  );
}
