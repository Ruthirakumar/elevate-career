import Link from "next/link";
import { Compass } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="bg-hero-glow flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-card-hover ring-1 ring-slate-900/5">
        <Logo size="md" className="justify-center" />
        <span className="mx-auto mt-8 flex size-14 items-center justify-center rounded-2xl bg-brand-blue/10 text-brand-blue">
          <Compass className="size-7" aria-hidden />
        </span>
        <h1 className="mt-5 text-2xl font-bold">Page not found</h1>
        <p className="mt-2 text-muted-foreground">
          We couldn&apos;t find that page, or you don&apos;t have access to it.
        </p>
        <Button asChild className="mt-8">
          <Link href="/">Go to the homepage</Link>
        </Button>
      </div>
    </div>
  );
}
