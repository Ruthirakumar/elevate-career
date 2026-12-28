import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, ClipboardCheck, FileText, GraduationCap, ListChecks, ShieldCheck, Sparkles, Users } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { StatCard } from "@/components/dashboard/stat-card";
import { Panel } from "@/components/dashboard/widgets";
import { requireRole } from "@/lib/auth/session";
import { getPlatformStats, listAudit } from "@/services/admin";
import { getAiSettings, spendThisMonth } from "@/services/ai/usage";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Admin" };

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/London" });
const v = (n: number | null) => (n == null ? "—" : n);

export default async function AdminHome() {
  await requireRole("admin");
  const [s, audit, spend, ai] = await Promise.all([
    getPlatformStats(),
    listAudit({ page: 1 }),
    spendThisMonth().catch(() => null),
    getAiSettings().catch(() => null),
  ]);
  const learningPending = s.practiceSessions7d == null;

  return (
    <>
      <PageHeader title="Admin overview" description="Platform statistics and recent activity." />

      <h2 className="mb-3 text-sm font-semibold tracking-wide text-muted-foreground uppercase">Accounts</h2>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Parents" value={s.parents} suffix={`+${s.newParents7d} this week`} icon={Users} />
        <StatCard label="Students" value={s.students} suffix={`+${s.newStudents7d} this week`} icon={GraduationCap} iconClassName="bg-brand-teal/10 text-[#0f766e]" />
        <StatCard label="Active students" value={v(s.activeStudents7d)} suffix="last 7 days" icon={Sparkles} iconClassName="bg-brand-amber/15 text-[#b45309]" />
        <StatCard label="Admins" value={s.admins} icon={ShieldCheck} iconClassName="bg-brand-purple/10 text-brand-purple" />
      </div>

      <h2 className="mt-8 mb-3 text-sm font-semibold tracking-wide text-muted-foreground uppercase">Learning (last 7 days)</h2>
      {learningPending && (
        <p className="mb-3 text-sm text-muted-foreground">Practice, mock and planner figures show “—” until their database updates (0006–0008) are applied.</p>
      )}
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Practice sessions" value={v(s.practiceSessions7d)} icon={ListChecks} iconClassName="bg-brand-teal/10 text-[#0f766e]" />
        <StatCard label="Questions answered" value={v(s.answers7d)} icon={ClipboardCheck} />
        <StatCard label="Mocks handed in" value={v(s.mocksSubmitted7d)} icon={FileText} iconClassName="bg-brand-purple/10 text-brand-purple" />
        <StatCard label="Study tasks set" value={v(s.tasksSet7d)} icon={BookOpen} iconClassName="bg-brand-amber/15 text-[#b45309]" />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <Panel title="Content">
          <dl className="space-y-2 text-sm">
            {[
              ["Published questions", s.questionsPublished, "/admin/questions"],
              ["Awaiting review", s.questionsAwaitingReview, "/admin/questions/review"],
              ["Published lessons", s.lessonsPublished, "/admin/curriculum"],
              ["Published mocks", v(s.mocksPublished), "/admin/mocks"],
            ].map(([k, n, href]) => (
              <div key={k as string} className="flex items-center justify-between gap-2">
                <dt><Link href={href as string} className="hover:underline">{k}</Link></dt>
                <dd className="font-semibold tabular-nums">{n}</dd>
              </div>
            ))}
          </dl>
        </Panel>
        <Panel title="AI spend this month" action={<Link href="/admin/ai" className="text-sm font-medium text-primary hover:underline">AI usage</Link>}>
          {spend == null ? (
            <p className="text-sm text-muted-foreground">Not available.</p>
          ) : (
            <p className="text-3xl font-bold tabular-nums">
              ${spend.toFixed(2)}
              {ai?.monthlyBudgetUsd != null && <span className="ml-2 text-sm font-normal text-muted-foreground">of ${ai.monthlyBudgetUsd} budget</span>}
            </p>
          )}
        </Panel>
        <Panel title="Billing" action={<Link href="/admin/subscriptions" className="text-sm font-medium text-primary hover:underline">Details</Link>}>
          <p className="text-sm text-muted-foreground">Not connected yet. Every family has full access.</p>
        </Panel>
      </div>

      <Panel
        title="Recent activity"
        className="mt-8"
        action={<Link href="/admin/audit" className="text-sm font-medium text-primary hover:underline">Full audit log</Link>}
      >
        {audit.rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">No activity yet.</p>
        ) : (
          <ul className="divide-y text-sm">
            {audit.rows.slice(0, 12).map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2 first:pt-0 last:pb-0">
                <span className="font-mono text-xs">{r.action}</span>
                <span className="text-muted-foreground">{r.actor ?? "System"}</span>
                <span className="ml-auto text-xs whitespace-nowrap text-muted-foreground">{when(r.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
