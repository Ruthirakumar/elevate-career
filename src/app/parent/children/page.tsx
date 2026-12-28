import type { Metadata } from "next";
import { PageHeader } from "@/components/layout/app-shell";
import { requireRole } from "@/lib/auth/session";
import { MAX_CHILDREN_PER_PARENT } from "@/lib/auth/roles";
import { listMyChildren } from "@/services/family";
import { ChildCard } from "../child-card";
import { AddChildForm } from "./add-child-form";
import { ChildActions } from "./child-actions";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Children" };

export default async function ChildrenPage() {
  const user = await requireRole("parent");
  const children = await listMyChildren(user.id);
  const canAdd = children.length < MAX_CHILDREN_PER_PARENT;

  return (
    <>
      <PageHeader
        title="Children"
        description="Create and manage your children's logins. Only you can see or change these."
      />
      <div className="grid gap-8 lg:grid-cols-[1fr_380px] lg:items-start">
        <section aria-labelledby="list-heading">
          <h2 id="list-heading" className="sr-only">
            Your children
          </h2>
          {children.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-muted-foreground">
              No children yet. Add one using the form.
            </p>
          ) : (
            <div className="grid gap-5 sm:grid-cols-2">
              {children.map((c) => (
                <ChildCard key={c.id} child={c} footer={<ChildActions childId={c.id} name={c.displayName} />} />
              ))}
            </div>
          )}
        </section>

        <section
          aria-labelledby="add-heading"
          className="rounded-3xl bg-white p-6 shadow-card ring-1 ring-slate-900/5 lg:sticky lg:top-24"
        >
          <h2 id="add-heading" className="text-lg font-semibold">
            Add a child
          </h2>
          {canAdd ? (
            <AddChildForm />
          ) : (
            <p className="mt-2 text-sm text-muted-foreground">
              You&apos;ve reached the limit of {MAX_CHILDREN_PER_PARENT} children on one account.
            </p>
          )}
        </section>
      </div>
    </>
  );
}
