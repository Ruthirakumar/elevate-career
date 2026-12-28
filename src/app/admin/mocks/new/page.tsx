import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { MockForm } from "../mock-form";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "New mock exam" };

export default async function NewMockPage() {
  await requireRole("admin");
  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
        <Link href="/admin/mocks"><ArrowLeft aria-hidden /> Mock exams</Link>
      </Button>
      <PageHeader title="New mock exam" description="Start with the details; you'll add questions next." />
      <section className="max-w-2xl rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5 sm:p-6">
        <MockForm />
      </section>
    </>
  );
}
