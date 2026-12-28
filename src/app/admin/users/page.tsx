import type { Metadata } from "next";
import Link from "next/link";
import { ChevronLeft, ChevronRight, CreditCard, Search } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { AppRole } from "@/lib/auth/roles";
import { requireRole } from "@/lib/auth/session";
import { cn } from "@/lib/utils";
import { listUsers, USERS_PAGE_SIZE } from "@/services/admin";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Users" };

const ROLES: { value: AppRole | null; label: string }[] = [
  { value: null, label: "All" },
  { value: "parent", label: "Parents" },
  { value: "student", label: "Students" },
  { value: "admin", label: "Admins" },
];
const ROLE_BADGE: Record<AppRole, "info" | "teal" | "purple"> = { parent: "info", student: "teal", admin: "purple" };
const date = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" }) : "Never";

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  await requireRole("admin");
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : "";
  const role = ROLES.find((r) => r.value === sp.role)?.value ?? null;
  const page = Math.max(1, Number(sp.page) || 1);
  const { rows, total } = await listUsers({ q, role, page });
  const pages = Math.max(1, Math.ceil(total / USERS_PAGE_SIZE));
  const href = (over: Record<string, string | number | null>) => {
    const p = new URLSearchParams();
    const v = { q: q || null, role, page: null, ...over };
    for (const [k, x] of Object.entries(v)) if (x != null && x !== "" && !(k === "page" && Number(x) === 1)) p.set(k, String(x));
    const s = p.toString();
    return s ? `?${s}` : "?";
  };

  return (
    <>
      <PageHeader
        title="Users"
        description="Parents, students and admins. Open an account to suspend or delete it."
        actions={
          <Button asChild variant="outline">
            <Link href="/admin/subscriptions"><CreditCard aria-hidden /> Subscriptions</Link>
          </Button>
        }
      />

      {sp.deleted === "1" && (
        <p role="status" className="mb-4 rounded-xl bg-success/10 px-4 py-3 text-sm text-success">The account and its data were deleted.</p>
      )}

      <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <nav aria-label="Filter by role" className="flex flex-wrap gap-1">
          {ROLES.map((r) => (
            <Link
              key={r.label}
              href={href({ role: r.value })}
              aria-current={r.value === role ? "page" : undefined}
              className={cn(
                "rounded-full px-3 py-1.5 text-sm font-medium",
                r.value === role ? "bg-primary text-primary-foreground" : "bg-white text-muted-foreground ring-1 ring-slate-900/10 hover:text-foreground",
              )}
            >
              {r.label}
            </Link>
          ))}
        </nav>
        <form role="search" className="flex gap-2 md:w-96">
          {role && <input type="hidden" name="role" value={role} />}
          <label htmlFor="q" className="sr-only">Search users</label>
          <Input id="q" name="q" defaultValue={q} placeholder="Name, username or email" maxLength={60} className="h-10" />
          <Button type="submit" variant="outline" className="h-10" aria-label="Search">
            <Search aria-hidden />
          </Button>
        </form>
      </div>

      <p className="mb-2 text-sm text-muted-foreground">
        {total} {total === 1 ? "account" : "accounts"}{q && ` matching “${q}”`}
      </p>

      {rows.length === 0 ? (
        <p className="rounded-2xl bg-white p-8 text-center text-muted-foreground shadow-card ring-1 ring-slate-900/5">No accounts found.</p>
      ) : (
        <ul className="divide-y overflow-hidden rounded-2xl bg-white shadow-card ring-1 ring-slate-900/5">
          {rows.map((u) => (
            <li key={u.id}>
              <Link href={`/admin/users/${u.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-slate-50 sm:px-5">
                <span className="min-w-0 flex-1 basis-56">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-medium">{u.displayName}</span>
                    <Badge variant={ROLE_BADGE[u.role]} className="capitalize">{u.role}</Badge>
                    {u.suspended && <Badge variant="destructive">Suspended</Badge>}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {u.role === "student" ? `@${u.username} · Year ${u.yearGroup}` : u.email ?? "—"}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground sm:w-32">
                  {u.role === "parent" ? `${u.childCount} ${u.childCount === 1 ? "child" : "children"}` : ""}
                </span>
                <span className="text-xs text-muted-foreground sm:w-48">
                  Joined {date(u.createdAt)} · last sign-in {date(u.lastSignInAt)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {pages > 1 && (
        <nav aria-label="Pages" className="mt-4 flex items-center justify-center gap-2">
          <Button asChild variant="outline" size="sm" className={cn(page <= 1 && "pointer-events-none opacity-50")}>
            <Link href={href({ page: page - 1 })} aria-disabled={page <= 1}><ChevronLeft aria-hidden /> Previous</Link>
          </Button>
          <span className="text-sm text-muted-foreground">Page {page} of {pages}</span>
          <Button asChild variant="outline" size="sm" className={cn(page >= pages && "pointer-events-none opacity-50")}>
            <Link href={href({ page: page + 1 })} aria-disabled={page >= pages}>Next <ChevronRight aria-hidden /></Link>
          </Button>
        </nav>
      )}
    </>
  );
}
