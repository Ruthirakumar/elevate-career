import { DatabaseZap } from "lucide-react";

/**
 * Shown when a feature's database update (migration) hasn't been applied yet,
 * so the page says so plainly instead of failing or showing made-up numbers.
 */
export function NotConnected({ what, migration = "0008" }: { what: string; migration?: string }) {
  return (
    <div role="status" className="flex items-start gap-3 rounded-2xl bg-warning/10 p-5 text-sm text-[#92400e] ring-1 ring-warning/30">
      <DatabaseZap className="mt-0.5 size-5 shrink-0" aria-hidden />
      <p>
        <strong>{what} isn&apos;t switched on yet.</strong> It needs database update {migration}. Once that&apos;s applied,
        real progress appears here automatically.
      </p>
    </div>
  );
}
