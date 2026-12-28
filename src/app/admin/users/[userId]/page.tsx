import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ShieldAlert } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { getUserDetail } from "@/services/admin";
import { DeleteAccountDialog, SuspendButton } from "./account-actions";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Account" };

const ROLE_BADGE = { parent: "info", student: "teal", admin: "purple" } as const;
const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" }) : "Never";
const n = (v: number | null) => (v == null ? "—" : v);

export default async function UserPage({ params }: PageProps<"/admin/users/[userId]">) {
  const admin = await requireRole("admin");
  const { userId } = await params;
  const u = await getUserDetail(userId);
  if (!u) notFound();
  const protectedAccount = u.role === "admin" || u.id === admin.id;

  const facts: [string, React.ReactNode][] = [
    ["Role", <Badge key="r" variant={ROLE_BADGE[u.role]} className="capitalize">{u.role}</Badge>],
    ["Status", u.suspended ? <Badge key="s" variant="destructive">Suspended</Badge> : <Badge key="s" variant="success">Active</Badge>],
    ...(u.role === "student"
      ? ([["Username", `@${u.username}`], ["Year group", `Year ${u.yearGroup}`], ["Target region", u.targetRegion ?? "—"]] as [string, React.ReactNode][])
      : ([["Email", u.email ?? "—"]] as [string, React.ReactNode][])),
    ["Joined", when(u.createdAt)],
    ["Last sign-in", when(u.lastSignInAt)],
  ];

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link href="/admin/users"><ArrowLeft aria-hidden /> Users</Link>
      </Button>
      <h1 className="text-2xl font-bold break-words sm:text-3xl">{u.displayName}</h1>

      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Account" className="lg:col-span-2">
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            {facts.map(([k, v]) => (
              <div key={k} className="min-w-0">
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="mt-0.5 font-medium break-words">{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        <Panel title="Actions">
          {protectedAccount ? (
            <p className="flex gap-2 text-sm text-muted-foreground">
              <ShieldAlert className="size-4 shrink-0" aria-hidden />
              Admin accounts can&apos;t be suspended or deleted here. Use the Supabase dashboard.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              <SuspendButton userId={u.id} suspended={u.suspended} />
              <DeleteAccountDialog
                userId={u.id}
                name={u.displayName}
                consequence={
                  u.role === "parent"
                    ? `This deletes the parent account and ${u.children.length ? "every child linked only to them, with all their practice, mock and planner data." : "their data."}`
                    : "This deletes the child's login and all their practice, mock and planner data."
                }
              />
            </div>
          )}
          <p className="mt-3 text-xs text-muted-foreground">Every action here is recorded in the audit log.</p>
          <Link href={`/admin/audit?actor=${u.id}`} className="mt-1 inline-block text-sm font-medium text-primary hover:underline">
            See this account&apos;s activity
          </Link>
        </Panel>
      </div>

      {u.role === "parent" && (
        <Panel title="Children" description="Linked student accounts">
          {u.children.length === 0 ? (
            <p className="text-sm text-muted-foreground">No children added yet.</p>
          ) : (
            <ul className="divide-y text-sm">
              {u.children.map((c) => (
                <li key={c.id} className="py-2.5 first:pt-0 last:pb-0">
                  <Link href={`/admin/users/${c.id}`} className="font-medium hover:underline">{c.displayName}</Link>
                  <span className="ml-2 text-muted-foreground">@{c.username} · Year {c.yearGroup}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      )}

      {u.role === "student" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Panel title="Parents">
            <ul className="space-y-1 text-sm">
              {u.parents.map((p) => (
                <li key={p.id}>
                  <Link href={`/admin/users/${p.id}`} className="font-medium hover:underline">{p.displayName}</Link>
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Learning activity">
            <dl className="grid grid-cols-3 gap-3 text-center">
              {[["Practice sessions", u.activity.practiceSessions], ["Mocks", u.activity.mocksSubmitted], ["Study tasks", u.activity.tasks]].map(([k, v]) => (
                <div key={k as string} className="flex flex-col-reverse rounded-xl bg-muted/60 px-2 py-3">
                  <dt className="text-xs text-muted-foreground">{k}</dt>
                  <dd className="text-xl font-bold tabular-nums">{n(v as number | null)}</dd>
                </div>
              ))}
            </dl>
          </Panel>
        </div>
      )}
    </div>
  );
}
