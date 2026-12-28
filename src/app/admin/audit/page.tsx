import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireRole } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import { AUDIT_PAGE_SIZE, listAudit } from "@/services/admin";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Audit log" };

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" });

export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  await requireRole("admin");
  const sp = await searchParams;
  const action = typeof sp.action === "string" ? sp.action : "";
  const actor = typeof sp.actor === "string" ? sp.actor : "";
  const page = Math.max(1, Number(sp.page) || 1);
  const { rows, total } = await listAudit({ action, actorId: actor, page });
  const pages = Math.max(1, Math.ceil(total / AUDIT_PAGE_SIZE));
  const href = (p: number) => {
    const u = new URLSearchParams();
    if (action) u.set("action", action);
    if (actor) u.set("actor", actor);
    if (p > 1) u.set("page", String(p));
    return `?${u.toString()}`;
  };

  return (
    <>
      <PageHeader title="Audit log" description="Security-relevant actions: sign-ups, account changes, question reviews, AI jobs, planner changes." />
      <form role="search" className="mb-4 flex max-w-md gap-2">
        {actor && <input type="hidden" name="actor" value={actor} />}
        <label htmlFor="action" className="sr-only">Filter by action</label>
        <Input id="action" name="action" defaultValue={action} placeholder="Filter by action, e.g. user. or question." maxLength={60} className="h-10" />
        <Button type="submit" variant="outline" className="h-10" aria-label="Filter"><Search aria-hidden /></Button>
      </form>
      {actor && (
        <p className="mb-3 text-sm text-muted-foreground">
          Showing one account&apos;s actions. <Link href={action ? `?action=${encodeURIComponent(action)}` : "?"} className="font-medium text-primary hover:underline">Show everyone</Link>
        </p>
      )}
      <p className="mb-2 text-sm text-muted-foreground">{total} {total === 1 ? "entry" : "entries"}</p>
      {rows.length === 0 ? (
        <p className="rounded-2xl bg-white p-8 text-center text-muted-foreground shadow-card ring-1 ring-slate-900/5">Nothing recorded yet.</p>
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5 text-sm">
          {rows.map((r) => (
            <li key={r.id} className="px-4 py-3 sm:px-5">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="font-mono text-xs font-semibold">{r.action}</span>
                <span className="text-muted-foreground">
                  by {r.actorId ? <Link href={`/admin/users/${r.actorId}`} className="hover:underline">{r.actor ?? "deleted account"}</Link> : "system"}
                </span>
                <span className="ml-auto text-xs whitespace-nowrap text-muted-foreground">{when(r.createdAt)}</span>
              </div>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {r.entityType}{r.entityId ? ` · ${r.entityId}` : ""}
              </p>
              {Object.keys(r.details).length > 0 && (
                <details className="mt-1">
                  <summary className="cursor-pointer text-xs text-primary">Details</summary>
                  <pre className="mt-1 overflow-x-auto rounded-lg bg-muted p-2 text-xs">{JSON.stringify(r.details, null, 2)}</pre>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
      {pages > 1 && (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-center gap-2">
          <Button asChild variant="outline" size="sm" className={cn(page <= 1 && "pointer-events-none opacity-50")}>
            <Link href={href(page - 1)} aria-disabled={page <= 1}><ChevronLeft aria-hidden /> Newer</Link>
          </Button>
          <span className="text-sm text-muted-foreground">Page {page} of {pages}</span>
          <Button asChild variant="outline" size="sm" className={cn(page >= pages && "pointer-events-none opacity-50")}>
            <Link href={href(page + 1)} aria-disabled={page >= pages}>Older <ChevronRight aria-hidden /></Link>
          </Button>
        </nav>
      )}
    </>
  );
}
