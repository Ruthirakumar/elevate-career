import Link from "next/link";
import { ArrowLeft, Construction } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

/**
 * Placeholder for routes whose backend isn't connected yet. Says so plainly,
 * so nobody mistakes it for a working feature.
 */
export function ComingSoon({ title, description }: { title: string; description: string }) {
  return (
    <div className="bg-hero-glow flex flex-1 items-center justify-center px-4 py-16">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center shadow-card-hover ring-1 ring-slate-900/5">
        <Link href="/" aria-label="Elevate home" className="inline-block">
          <Logo size="md" />
        </Link>
        <span className="mx-auto mt-8 flex size-14 items-center justify-center rounded-2xl bg-warning/10 text-warning">
          <Construction className="size-7" aria-hidden />
        </span>
        <Badge variant="warning" className="mt-5">
          Not available yet
        </Badge>
        <h1 className="mt-3 text-2xl font-bold">{title}</h1>
        <p className="mt-2 text-muted-foreground">{description}</p>
        <Button asChild variant="outline" className="mt-8">
          <Link href="/">
            <ArrowLeft aria-hidden />
            Back to home
          </Link>
        </Button>
      </div>
    </div>
  );
}
