import type { Metadata } from "next";
import Link from "next/link";
import { SignupForm } from "./signup-form";

export const metadata: Metadata = { title: "Create a parent account", robots: { index: false } };

export default function SignupPage() {
  return (
    <div className="rounded-3xl bg-white p-6 shadow-card-hover ring-1 ring-slate-900/5 sm:p-8">
      <h1 className="text-2xl font-bold">Create a parent account</h1>
      <p className="mt-1 text-muted-foreground">
        You&apos;ll add your children and set up their logins next. They don&apos;t need an email
        address.
      </p>
      <div className="mt-6">
        <SignupForm />
      </div>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-primary hover:underline">
          Log in
        </Link>
      </p>
    </div>
  );
}
