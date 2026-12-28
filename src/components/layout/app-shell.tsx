import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { signOut } from "@/app/(auth)/actions";
import type { CurrentUser } from "@/lib/auth/session";
import { AppNav, type AppNavItem } from "./app-nav";
import { UserMenu } from "./user-menu";

/** Signed-in chrome shared by the student, parent and admin areas. */
export function AppShell({
  user,
  nav,
  rootHref,
  children,
}: {
  user: CurrentUser;
  nav: AppNavItem[];
  rootHref: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="sticky top-0 z-40 print:hidden border-b border-slate-900/5 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link href={rootHref} aria-label="Elevate home" className="rounded-lg">
            <Logo size="sm" />
          </Link>
          <div className="hidden min-w-0 flex-1 justify-center md:flex">
            <AppNav items={nav} rootHref={rootHref} />
          </div>
          <UserMenu name={user.displayName} role={user.role} signOutAction={signOut} />
        </div>
        <div className="border-t border-slate-900/5 px-4 py-2 md:hidden">
          <AppNav items={nav} rootHref={rootHref} />
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 print:max-w-none print:p-0">
        {children}
      </main>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold sm:text-3xl">{title}</h1>
        {description && <p className="mt-1 text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2 lg:shrink-0 lg:justify-end">{actions}</div>}
    </div>
  );
}
