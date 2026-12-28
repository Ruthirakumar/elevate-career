import { AppShell } from "@/components/layout/app-shell";
import { requireRole } from "@/lib/auth/session";

export const instant = false;

const NAV = [
  { label: "Home", href: "/student" },
  { label: "Subjects", href: "/student/subjects" },
  { label: "Practice", href: "/student/practice" },
  { label: "Mocks", href: "/student/mocks" },
];

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole("student");
  return (
    <AppShell user={user} nav={NAV} rootHref="/student">
      {children}
    </AppShell>
  );
}
