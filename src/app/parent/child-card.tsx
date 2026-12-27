import { GraduationCap, MapPin, UserRound } from "lucide-react";
import type { Child } from "@/services/family";

const PALETTE = ["bg-brand-blue", "bg-brand-teal", "bg-brand-purple", "bg-brand-amber"];

export function ChildCard({ child, footer }: { child: Child; footer?: React.ReactNode }) {
  const colour = PALETTE[child.displayName.charCodeAt(0) % PALETTE.length];
  return (
    <article className="flex flex-col rounded-2xl bg-white p-5 shadow-card ring-1 ring-slate-900/5">
      <div className="flex items-center gap-3">
        <span
          className={`flex size-12 shrink-0 items-center justify-center rounded-2xl text-lg font-bold text-white ${colour}`}
          aria-hidden
        >
          {child.displayName[0]?.toUpperCase()}
        </span>
        <div className="min-w-0">
          <h3 className="truncate font-semibold">{child.displayName}</h3>
          <p className="flex items-center gap-1 text-sm text-muted-foreground">
            <UserRound className="size-3.5" aria-hidden />
            <span className="sr-only">Username:</span> {child.username}
          </p>
        </div>
      </div>
      <dl className="mt-4 flex flex-wrap gap-2 text-xs">
        <div className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-1">
          <GraduationCap className="size-3.5" aria-hidden />
          <dt className="sr-only">Year group</dt>
          <dd>Year {child.yearGroup}</dd>
        </div>
        {child.targetRegion && (
          <div className="flex items-center gap-1 rounded-full bg-muted px-2.5 py-1">
            <MapPin className="size-3.5" aria-hidden />
            <dt className="sr-only">Target region</dt>
            <dd>{child.targetRegion}</dd>
          </div>
        )}
      </dl>
      {footer && <div className="mt-5 flex flex-wrap gap-2 border-t pt-4">{footer}</div>}
    </article>
  );
}
