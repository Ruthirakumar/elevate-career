import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { AUTH_LINKS, MARKETING_NAV } from "./site-nav";

const COLUMNS = [
  { title: "Explore", links: MARKETING_NAV.map(({ label, href }) => ({ label, href })) },
  {
    title: "Account",
    links: [
      { label: "Log in", href: AUTH_LINKS.login },
      { label: "Create a parent account", href: AUTH_LINKS.signup },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t bg-white">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr]">
        <div className="space-y-4">
          <Logo size="md" withTagline />
          <p className="max-w-sm text-sm text-muted-foreground">
            Structured 11+ preparation for children in the UK, with clear progress insight for the
            parents who support them.
          </p>
        </div>

        {COLUMNS.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <h2 className="text-sm font-semibold">{col.title}</h2>
            <ul className="mt-3 space-y-2">
              {col.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>
      <div className="border-t">
        <p className="mx-auto max-w-6xl px-4 py-5 text-xs text-muted-foreground sm:px-6">
          © Elevate. Made for UK families preparing for the 11+.
        </p>
      </div>
    </footer>
  );
}
