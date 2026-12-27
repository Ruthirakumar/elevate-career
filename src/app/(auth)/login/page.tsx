import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Log in", robots: { index: false } };

export default function LoginPage() {
  return (
    <div className="rounded-3xl bg-white p-6 shadow-card-hover ring-1 ring-slate-900/5 sm:p-8">
      <h1 className="text-2xl font-bold">Welcome back</h1>
      <p className="mt-1 text-muted-foreground">Log in to carry on learning.</p>
      <div className="mt-6">
        <Suspense fallback={<Skeleton className="h-72 w-full rounded-2xl" />}>
          <LoginForm />
        </Suspense>
      </div>
      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to Elevate?{" "}
        <Link href="/signup" className="font-semibold text-primary hover:underline">
          Create a parent account
        </Link>
      </p>
    </div>
  );
}
