"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export type AppNavItem = { label: string; href: string };

/** Highlights the current section. `exact` items match only their own path. */
export function AppNav({ items, rootHref }: { items: AppNavItem[]; rootHref: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Sections" className="-mx-1 flex gap-1 overflow-x-auto px-1">
      {items.map((item) => {
        const active =
          item.href === rootHref ? pathname === item.href : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-accent text-accent-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
