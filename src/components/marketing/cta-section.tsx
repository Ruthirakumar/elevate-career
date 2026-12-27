import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AUTH_LINKS } from "@/components/layout/site-nav";

export function CtaSection() {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-20 sm:px-6 sm:pb-24">
      <div className="bg-brand-gradient relative overflow-hidden rounded-3xl px-6 py-14 text-center text-white sm:px-12">
        <div aria-hidden className="absolute -top-20 -left-16 size-64 rounded-full bg-white/10" />
        <div
          aria-hidden
          className="absolute -right-10 -bottom-24 size-72 rounded-full bg-white/10"
        />
        <div className="relative mx-auto max-w-2xl space-y-5">
          <h2 className="text-3xl font-bold tracking-tight text-balance text-white sm:text-4xl">
            Give your child a confident start to the 11+
          </h2>
          <p className="text-lg text-white/85">
            Create your parent account, add your children and set their first study plan in minutes.
          </p>
          <div className="flex flex-col justify-center gap-3 pt-2 sm:flex-row">
            <Button asChild size="lg" className="bg-white text-primary hover:bg-white/90">
              <Link href={AUTH_LINKS.signup}>
                Create a parent account
                <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button
              asChild
              size="lg"
              variant="outline"
              className="border-white/40 bg-transparent text-white hover:bg-white/10 hover:text-white"
            >
              <Link href={AUTH_LINKS.login}>Log in</Link>
            </Button>
          </div>
        </div>
      </div>
    </section>
  );
}
