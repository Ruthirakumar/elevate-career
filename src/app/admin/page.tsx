import type { Metadata } from "next";
import { GraduationCap, ShieldCheck, Users } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { StatCard } from "@/components/dashboard/stat-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requireRole } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Admin" };

const dateFmt = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" });

export default async function AdminHome() {
  await requireRole("admin");
  // The admin's own session: RLS (is_admin) grants read access to everything.
  const supabase = await createClient();

  const countRole = async (role: string) =>
    (await supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", role)).count ?? 0;

  const [parents, students, admins, audit] = await Promise.all([
    countRole("parent"),
    countRole("student"),
    countRole("admin"),
    supabase
      .from("audit_logs")
      .select("id, action, entity_type, created_at, profiles(display_name)")
      .order("created_at", { ascending: false })
      .limit(15),
  ]);

  return (
    <>
      <PageHeader title="Admin overview" description="Platform accounts and recent activity." />
      <div className="grid gap-5 sm:grid-cols-3">
        <StatCard label="Parents" value={parents} icon={Users} />
        <StatCard label="Students" value={students} icon={GraduationCap} iconClassName="bg-brand-teal/10 text-[#0f766e]" />
        <StatCard label="Admins" value={admins} icon={ShieldCheck} iconClassName="bg-brand-purple/10 text-brand-purple" />
      </div>

      <section aria-labelledby="audit-heading" className="mt-10 rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5">
        <h2 id="audit-heading" className="mb-3 text-lg font-semibold">
          Recent activity
        </h2>
        {audit.error ? (
          <p className="text-sm text-destructive">Couldn&apos;t load activity: {audit.error.message}</p>
        ) : (audit.data ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">No activity yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Who</TableHead>
                <TableHead>Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {audit.data!.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="whitespace-nowrap text-muted-foreground">
                    {dateFmt.format(new Date(row.created_at))}
                  </TableCell>
                  <TableCell>
                    {(row.profiles as unknown as { display_name: string } | null)?.display_name ?? "System"}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{row.action}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </>
  );
}
