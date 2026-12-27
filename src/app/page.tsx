import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

/** Temporary landing page. Replaced by the full marketing homepage in Phase 2. */
export default function Home() {
  return (
    <main className="bg-hero-glow flex flex-1 flex-col items-center justify-center gap-8 px-6 py-24 text-center">
      <Logo size="lg" />
      <h1 className="max-w-2xl text-4xl font-extrabold tracking-tight sm:text-5xl">
        Elevate Your Learning. <span className="text-brand-gradient">Empower Your Future.</span>
      </h1>
      <p className="max-w-xl text-lg text-muted-foreground">
        Structured 11+ preparation for children, with clear progress insights for parents. The full homepage arrives in Phase 2.
      </p>
      <Button size="lg" asChild>
        <Link href="/design-system">
          View the design system <ArrowRight data-icon="inline-end" />
        </Link>
      </Button>
    </main>
  );
}
