import { AppShell } from "@/components/layout/app-shell";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

const NAV = [
  { label: "Overview", href: "/admin" },
  { label: "Users", href: "/admin/users" },
  { label: "Curriculum", href: "/admin/curriculum" },
  { label: "Questions", href: "/admin/questions" },
  { label: "Mocks", href: "/admin/mocks" },
  { label: "AI", href: "/admin/ai" },
  { label: "Settings", href: "/admin/settings" },
];

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("admin");
  return (
    <AppShell user={user} nav={NAV} rootHref="/admin">
      {children}
    </AppShell>
  );
}
