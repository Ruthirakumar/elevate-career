import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, BarChart3, CalendarCheck, FileDown, UserPlus } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { listMyChildren } from "@/services/family";
import { ChildCard } from "./child-card";

export const metadata: Metadata = { title: "Parent dashboard" };

const COMING = [
  { icon: BarChart3, title: "Progress by subject", text: "Scores, time spent and weak topics for each child." },
  { icon: CalendarCheck, title: "Study plans", text: "Set weekly plans and assign tasks." },
  { icon: FileDown, title: "PDF reports", text: "Download a progress summary." },
];

export default async function ParentHome() {
  const user = await requireRole("parent");
  const children = await listMyChildren(user.id);

  return (
    <>
      <PageHeader
        title={`Hello, ${user.displayName}`}
        description="Manage your children's accounts and follow their progress."
        actions={
          <Button asChild>
            <Link href="/parent/children">
              <UserPlus aria-hidden /> Add a child
            </Link>
          </Button>
        }
      />

      {children.length === 0 ? (
        <div className="rounded-3xl bg-white p-8 text-center shadow-card ring-1 ring-slate-900/5 sm:p-12">
          <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-brand-blue/10 text-brand-blue">
            <UserPlus className="size-7" aria-hidden />
          </span>
          <h2 className="mt-5 text-xl font-semibold">Add your first child</h2>
          <p className="mx-auto mt-2 max-w-md text-muted-foreground">
            Choose a username and password for them. They&apos;ll use these to log in. No email
            address needed.
          </p>
          <Button asChild size="lg" className="mt-6">
            <Link href="/parent/children">
              Add a child <ArrowRight aria-hidden />
            </Link>
          </Button>
        </div>
      ) : (
        <section aria-labelledby="children-heading">
          <h2 id="children-heading" className="mb-4 text-lg font-semibold">
            Your children
          </h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {children.map((c) => (
              <ChildCard key={c.id} child={c} />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="coming-heading" className="mt-12">
        <div className="mb-4 flex items-center gap-3">
          <h2 id="coming-heading" className="text-lg font-semibold">
            Progress insights
          </h2>
          <Badge variant="warning">Coming next</Badge>
        </div>
        <ul className="grid gap-4 sm:grid-cols-3">
          {COMING.map(({ icon: Icon, title, text }) => (
            <li key={title} className="rounded-2xl border border-dashed border-slate-300 p-5">
              <Icon className="size-5 text-muted-foreground" aria-hidden />
              <p className="mt-3 font-medium">{title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
