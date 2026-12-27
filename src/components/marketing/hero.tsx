import Link from "next/link";
import { ArrowRight, BadgeCheck, Flame, LineChart, ShieldCheck, Star } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ProgressRing } from "@/components/dashboard/progress-ring";
import { AUTH_LINKS } from "@/components/layout/site-nav";
import { SUBJECT_THEMES, type SubjectThemeKey } from "@/lib/subject-theme";

const PROMISES = [
  { icon: BadgeCheck, text: "Every question checked by a person" },
  { icon: LineChart, text: "Clear progress for parents" },
  { icon: ShieldCheck, text: "No public profiles or chat" },
];

/** Illustration only. Labelled "Example" in the UI. */
const EXAMPLE_SUBJECTS: { name: string; theme: SubjectThemeKey; value: number }[] = [
  { name: "Maths", theme: "maths", value: 72 },
  { name: "English", theme: "english", value: 58 },
  { name: "Verbal", theme: "verbal", value: 46 },
  { name: "Non-Verbal", theme: "nonverbal", value: 34 },
];

export function Hero() {
  return (
    <section className="bg-hero-glow relative overflow-hidden">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 pt-14 pb-20 sm:px-6 md:pt-20 lg:grid-cols-[1.1fr_1fr] lg:pb-28">
        <div className="space-y-7">
          <Badge variant="info" className="h-7 gap-1.5 px-3 text-sm">
            <Star className="size-3.5" aria-hidden />
            11+ preparation for Years 4 to 6
          </Badge>

          <h1 className="text-4xl leading-[1.1] font-extrabold tracking-tight text-balance sm:text-5xl lg:text-6xl">
            <span className="block">Elevate Your Learning.</span>
            <span className="text-brand-gradient block pb-1">Empower Your Future.</span>
          </h1>

          <p className="max-w-xl text-lg text-pretty text-muted-foreground sm:text-xl">
            Bite-sized lessons, topic practice and timed mock exams across Maths, English, Verbal
            and Non-Verbal Reasoning, with a parent dashboard that shows exactly where to help.
          </p>

          <div className="flex flex-col gap-3 sm:flex-row">
            <Button asChild size="lg">
              <Link href={AUTH_LINKS.signup}>
                Create a parent account
                <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="bg-white">
              <Link href="/#how-it-works">See how it works</Link>
            </Button>
          </div>

          <ul className="flex flex-col gap-x-6 gap-y-2 text-sm text-muted-foreground sm:flex-row sm:flex-wrap">
            {PROMISES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-2">
                <Icon className="size-4 text-brand-teal" aria-hidden />
                {text}
              </li>
            ))}
          </ul>
        </div>

        <HeroPreview />
      </div>
    </section>
  );
}

function HeroPreview() {
  return (
    <figure
      className="relative mx-auto w-full max-w-md lg:max-w-none"
      aria-label="Example student dashboard"
    >
      <div
        aria-hidden
        className="absolute -inset-6 -z-10 rounded-[2.5rem] bg-brand-gradient opacity-15 blur-3xl"
      />

      <div className="relative">
        <div className="rounded-3xl bg-white p-5 shadow-card-hover ring-1 ring-slate-900/5 sm:p-6">
          <div className="bg-brand-gradient relative overflow-hidden rounded-2xl p-5 text-white">
            <div
              aria-hidden
              className="absolute -top-10 -right-8 size-36 rounded-full bg-white/10"
            />
            <p className="text-sm text-white/80">Good afternoon</p>
            <p className="text-2xl font-bold">Hello, Amira!</p>
            <div className="mt-4 flex items-center gap-4 text-sm">
              <span className="flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1">
                <Flame className="size-4 text-amber-300" aria-hidden />
                6-day streak
              </span>
              <span className="text-white/85">Target: Kent Test</span>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-[auto_1fr] items-center gap-5">
            <ProgressRing value={64} size={96} stroke={10} label="Overall readiness">
              <span className="text-xl font-bold">64%</span>
            </ProgressRing>
            <ul className="space-y-3">
              {EXAMPLE_SUBJECTS.map((s) => {
                const theme = SUBJECT_THEMES[s.theme];
                return (
                  <li key={s.name}>
                    <div className="mb-1 flex justify-between text-xs font-medium">
                      <span>{s.name}</span>
                      <span className="text-muted-foreground">{s.value}%</span>
                    </div>
                    <Progress
                      value={s.value}
                      indicatorClassName={theme.bar}
                      aria-label={`${s.name} progress`}
                    />
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        <div className="relative mt-4 flex w-fit items-center sm:absolute sm:-bottom-12 sm:-left-8 sm:mt-0 gap-3 rounded-2xl bg-white px-4 py-3 shadow-card-hover ring-1 ring-slate-900/5">
          <span className="flex size-9 items-center justify-center rounded-xl bg-success/10 text-success">
            <BadgeCheck className="size-5" aria-hidden />
          </span>
          <div className="text-sm">
            <p className="font-semibold">Mock exam complete</p>
            <p className="text-muted-foreground">Verbal Reasoning · 41/50</p>
          </div>
        </div>
      </div>

      <figcaption className="mt-4 text-right sm:mt-16 text-xs text-muted-foreground">
        Example dashboard, for illustration
      </figcaption>
    </figure>
  );
}
