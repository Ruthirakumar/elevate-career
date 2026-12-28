import type { Metadata } from "next";
import { Download, ShieldCheck } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Panel } from "@/components/dashboard/widgets";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { listMyChildren } from "@/services/family";
import { DeleteAccountForm } from "./delete-form";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Account and privacy" };

export default async function AccountPage() {
  const parent = await requireRole("parent");
  const children = await listMyChildren(parent.id);
  return (
    <>
      <PageHeader title="Account and privacy" description="Your data, and your children's, belongs to you." />
      <div className="max-w-3xl space-y-6">
        <Panel title="What we keep">
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            <li>Your name, email and password (the password is stored only as a secure hash by our sign-in provider).</li>
            <li>For each child: a display name, username, school year and optional target region. No email, surname, date of birth or school.</li>
            <li>Their answers, scores, mock results and study tasks, so you can both see progress.</li>
            <li>A security log of important actions (for example sign-ups and account changes).</li>
          </ul>
          <p className="mt-3 flex items-start gap-2 text-sm text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />
            Children&apos;s profiles are never public, and there is no messaging between users.
          </p>
        </Panel>

        <Panel title="Download your data" description="A copy of everything above, as a JSON file.">
          <Button asChild variant="outline">
            {/* A plain link: the browser downloads the file. */}
            <a href="/parent/account/export" download>
              <Download aria-hidden /> Download my family&apos;s data
            </a>
          </Button>
        </Panel>

        <Panel title="Delete your account" description="This can't be undone.">
          <p className="mb-4 text-sm text-muted-foreground">
            Deletes your account{children.length ? ` and ${children.length === 1 ? "your child's account" : `your ${children.length} children's accounts`}` : ""}, with
            all answers, scores, mock results and study tasks. Download your data first if you want to keep a copy.
          </p>
          <DeleteAccountForm />
        </Panel>
      </div>
    </>
  );
}
