import { AppShell } from "@/components/layout/app-shell";
import { requireRole } from "@/lib/auth/session";

// Reads the session on every request; opt out of instant-navigation validation.
export const instant = false;

const NAV = [
  { label: "Overview", href: "/parent" },
  { label: "Children", href: "/parent/children" },
  { label: "Account", href: "/parent/account" },
];

export default async function ParentLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("parent");
  return (
    <AppShell user={user} nav={NAV} rootHref="/parent">
      {children}
    </AppShell>
  );
}
