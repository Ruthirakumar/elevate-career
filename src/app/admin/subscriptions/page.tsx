import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, CreditCard } from "lucide-react";
import { Panel } from "@/components/dashboard/widgets";
import { PageHeader } from "@/components/layout/app-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/lib/auth/session";
import { getPlatformStats } from "@/services/admin";

// Per-user data on every request: navigating here waits for the server (see the area layout).
export const instant = false;

export const metadata: Metadata = { title: "Subscriptions" };

/**
 * NOT YET CONNECTED: there is no payment provider. This page says so plainly
 * and shows only real numbers (how many families currently have access).
 */
export default async function SubscriptionsPage() {
  await requireRole("admin");
  const s = await getPlatformStats();
  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-2">
        <Link href="/admin/users"><ArrowLeft aria-hidden /> Users</Link>
      </Button>
      <PageHeader title="Subscriptions" description="Plans and billing for parent accounts." />
      <div className="max-w-3xl space-y-6">
        <div role="status" className="flex items-start gap-3 rounded-2xl bg-warning/10 p-5 text-sm text-[#92400e] ring-1 ring-warning/30">
          <CreditCard className="mt-0.5 size-5 shrink-0" aria-hidden />
          <div>
            <p className="flex flex-wrap items-center gap-2 font-semibold">
              Billing isn&apos;t connected yet <Badge variant="warning">Not connected</Badge>
            </p>
            <p className="mt-1">
              No payment provider is set up, so nobody is charged and every family has full access. Plans, prices, trials and
              invoices will appear here once billing is connected.
            </p>
          </div>
        </div>

        <Panel title="Who has access today">
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[["Parent accounts", s.parents], ["Children", s.students], ["New parents (7 days)", s.newParents7d]].map(([k, v]) => (
              <div key={k} className="flex flex-col-reverse rounded-xl bg-muted/60 px-3 py-2">
                <dt className="text-xs text-muted-foreground">{k}</dt>
                <dd className="text-xl font-bold tabular-nums">{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        <Panel title="What connecting billing involves">
          <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
            <li>Choose a payment provider (for example Stripe) and create the plans and prices there.</li>
            <li>Add a subscriptions table linked to parent accounts, written only by the server from the provider&apos;s webhooks.</li>
            <li>Send parents to the provider&apos;s hosted checkout and billing portal, so card details never touch this app.</li>
            <li>Decide what happens when a subscription lapses (for example read-only access to progress).</li>
          </ol>
        </Panel>
      </div>
    </>
  );
}
